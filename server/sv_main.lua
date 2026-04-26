-- ═══════════════════════════════════════════════════════════
-- HOTEL SERVER LOGIC
-- Rentals (in-memory), admin events, ox_inventory stash registration
-- ═══════════════════════════════════════════════════════════

-- Persistent rental tracking. Identifier-keyed so it survives reconnects + restarts.
local rentals          = {}  -- [hotelId][roomId] = identifier
local identifierRental = {}  -- [identifier]      = { hotelId, roomId, expiresAt = unix-seconds-or-nil }
local playerRental     = {}  -- [source]          = { hotelId, roomId, expiresAt }  (live session cache)

-- Set true once LoadHotels + rental restoration finish.
-- Clients that requestSync mid-boot get queued until then so they never see an empty snapshot.
local ServerReady = false
local pendingSyncQueue = {}

-- Deadman safety: if storageReady never fires within 15 seconds, mark ready
-- anyway so clients aren't queued forever. They'll get whatever empty cache
-- exists, then re-sync once data lands.
CreateThread(function()
    Wait(15000)
    if not ServerReady then
        print('[nex_hotels][WARN] storageReady never fired within 15s — forcing ServerReady=true.')
        ServerReady = true
        for src in pairs(pendingSyncQueue) do
            if GetPlayerName(src) then
                TriggerClientEvent('nex_hotels:client:sync', src, SnapshotForClient and SnapshotForClient() or {})
            end
        end
        pendingSyncQueue = {}
    end
end)

-- Defensive: an outdated config.lua might be missing Config.Rent entirely.
Config.Rent = Config.Rent or {}
Config.Rent.MinDays = Config.Rent.MinDays or 1
Config.Rent.MaxDays = Config.Rent.MaxDays or 30
Config.Rent.SweepIntervalMs = Config.Rent.SweepIntervalMs or 60000

local function clampDays(days)
    days = tonumber(days) or Config.Rent.MinDays
    if days < Config.Rent.MinDays then days = Config.Rent.MinDays end
    if days > Config.Rent.MaxDays then days = Config.Rent.MaxDays end
    return math.floor(days)
end

local function isRoomRented(hotelId, roomId)
    return rentals[hotelId] and rentals[hotelId][roomId] ~= nil
end

local function broadcastSync()
    TriggerClientEvent('nex_hotels:client:sync', -1, SnapshotForClient())
end

local function buildOccupancy()
    -- { [hotelId] = { [roomId] = true } }  (booleans only — no leaking source IDs)
    local occ = {}
    for hotelId, rooms in pairs(rentals) do
        local m = {}
        for roomId, src in pairs(rooms) do
            if src then m[roomId] = true end
        end
        occ[hotelId] = m
    end
    return occ
end

local function broadcastOccupancy()
    TriggerClientEvent('nex_hotels:client:occupancy', -1, buildOccupancy())
end

-- ─── ox_inventory stash registration ─────────────────────────
-- Registers two stashes per room (storage + safe) when storage layer is ready.

local function stashId(kind, hotelId, roomId)
    return ('hotel_%d_room_%d_%s'):format(hotelId, roomId, kind)
end

local function minibarShopId(hotelId, roomId)
    return ('hotel_minibar_%d_%d'):format(hotelId, roomId)
end

local function registerRoomStashes(hotel, room)
    if GetResourceState('ox_inventory') ~= 'started' then return end
    if room.storage then
        exports.ox_inventory:RegisterStash(
            stashId('storage', hotel.id, room.id),
            ('%s — %s — Storage'):format(hotel.name, room.label),
            50, 100000, false
        )
    end
    if room.safe then
        exports.ox_inventory:RegisterStash(
            stashId('safe', hotel.id, room.id),
            ('%s — %s — Safe'):format(hotel.name, room.label),
            10, 25000, false
        )
    end
    if room.minibar and Config.Minibar and #Config.Minibar > 0 then
        exports.ox_inventory:RegisterShop(minibarShopId(hotel.id, room.id), {
            name = ('%s — %s — Minibar'):format(hotel.name, room.label),
            inventory = Config.Minibar,
        })
    end
end

AddEventHandler('nex_hotels:server:storageReady', function()
    -- Stash registration — wrapped, ox_inventory might not be up yet
    pcall(function()
        for _, hotel in pairs(GetHotels()) do
            for _, room in pairs(hotel.rooms) do
                registerRoomStashes(hotel, room)
            end
        end
    end)

    -- Restore persistent rentals from DB — wrapped, defensive
    pcall(function()
        MySQL.update.await('DELETE FROM nex_hotel_rentals WHERE expires_at IS NOT NULL AND expires_at < NOW()')
        local rows = MySQL.query.await(
            'SELECT hotel_id, room_id, owner_identifier, UNIX_TIMESTAMP(expires_at) AS expires_unix FROM nex_hotel_rentals'
        ) or {}
        for _, row in ipairs(rows) do
            rentals[row.hotel_id] = rentals[row.hotel_id] or {}
            rentals[row.hotel_id][row.room_id] = row.owner_identifier
            identifierRental[row.owner_identifier] = {
                hotelId = row.hotel_id, roomId = row.room_id,
                expiresAt = row.expires_unix and math.floor(row.expires_unix) or nil,
            }
        end
        print(('[nex_hotels] Restored %d active rental(s) from database.'):format(#rows))
    end)

    -- ALWAYS flip the gate — even if something above failed, players are unblocked.
    ServerReady = true
    print('[nex_hotels] Server is READY. Draining queued sync requests…')

    pcall(broadcastOccupancy)

    -- Drain any clients that requested a sync before we were ready
    local drained = 0
    for src in pairs(pendingSyncQueue) do
        if GetPlayerName(src) then
            TriggerClientEvent('nex_hotels:client:sync', src, SnapshotForClient())
            TriggerClientEvent('nex_hotels:client:occupancy', src, buildOccupancy())
            local identifier = BridgeServer.GetIdentifier(src)
            if identifier and identifierRental[identifier] then
                local r = identifierRental[identifier]
                playerRental[src] = { hotelId = r.hotelId, roomId = r.roomId, expiresAt = r.expiresAt }
                TriggerClientEvent('nex_hotels:client:setRental', src, r.hotelId, r.roomId, r.expiresAt)
            end
            drained = drained + 1
        end
    end
    pendingSyncQueue = {}
    print(('[nex_hotels] Drained %d queued client(s).'):format(drained))
end)

-- ─── Background eviction sweep ─────────────────────────────
-- Every Config.Rent.SweepIntervalMs, evict any rentals past their expiry.
-- Works whether the renter is online or not.
local function getOnlineSourceFor(identifier)
    for src, _ in pairs(playerRental) do
        if BridgeServer.GetIdentifier(src) == identifier then return src end
    end
    return nil
end

local function evictRental(identifier, hotelId, roomId, reason)
    -- DB
    MySQL.update.await('DELETE FROM nex_hotel_rentals WHERE owner_identifier = ?', { identifier })
    -- Cache
    if rentals[hotelId] then rentals[hotelId][roomId] = nil end
    identifierRental[identifier] = nil
    -- Online player session — boot them out if they're inside, clear blip etc.
    local src = getOnlineSourceFor(identifier)
    if src then
        playerRental[src] = nil
        local hotel = GetHotel(hotelId)
        local out = hotel and hotel.exit
        if not out or (out.x == 0 and out.y == 0 and out.z == 0) then out = hotel and hotel.entrance or nil end
        TriggerClientEvent('nex_hotels:client:clearRental', src, out)
        TriggerClientEvent('nex_hotels:client:notify', src, reason or 'Your rental has expired.', 'warning')
    end
    print(('[nex_hotels] Evicted rental %s from hotel %d room %d (%s)'):format(identifier, hotelId, roomId, reason or 'expired'))
end

CreateThread(function()
    while true do
        Wait(Config.Rent.SweepIntervalMs or 60000)
        local now = os.time()
        local toEvict = {}
        for identifier, r in pairs(identifierRental) do
            if r.expiresAt and r.expiresAt <= now then
                toEvict[#toEvict + 1] = { identifier = identifier, hotelId = r.hotelId, roomId = r.roomId }
            end
        end
        if #toEvict > 0 then
            for _, e in ipairs(toEvict) do
                evictRental(e.identifier, e.hotelId, e.roomId, 'Your rental has expired.')
            end
            broadcastOccupancy()
        end
    end
end)

-- ─── PLAYER ──────────────────────────────────────────────────

RegisterNetEvent('nex_hotels:server:requestSync', function()
    local source = source

    -- If a client requests sync before storage is ready, queue them and they'll
    -- be drained when storageReady fires. Prevents empty-snapshot races on cold boot.
    if not ServerReady then
        pendingSyncQueue[source] = true
        return
    end

    TriggerClientEvent('nex_hotels:client:sync', source, SnapshotForClient())
    TriggerClientEvent('nex_hotels:client:occupancy', source, buildOccupancy())

    -- Identifier (citizenid) is the source of truth — re-attach if the current
    -- character has an active rental in the DB, otherwise leave the client UI clean.
    local identifier = BridgeServer.GetIdentifier(source)
    if identifier and identifierRental[identifier] then
        local r = identifierRental[identifier]
        playerRental[source] = { hotelId = r.hotelId, roomId = r.roomId, expiresAt = r.expiresAt }
        TriggerClientEvent('nex_hotels:client:setRental', source, r.hotelId, r.roomId, r.expiresAt)
    else
        playerRental[source] = nil
    end
end)

RegisterNetEvent('nex_hotels:server:rent', function(hotelId, roomId, days)
    local source = source
    local hotel = GetHotel(hotelId); if not hotel then return end
    local room  = GetRoom(hotelId, roomId); if not room then return end

    days = clampDays(days)
    local total = (room.price or 0) * days

    local identifier = BridgeServer.GetIdentifier(source)
    if not identifier then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not identify your account.', 'error')
        return
    end

    if identifierRental[identifier] then
        TriggerClientEvent('nex_hotels:client:notify', source, 'You are already renting a room.', 'error')
        return
    end
    if isRoomRented(hotelId, roomId) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'That room is currently rented.', 'error')
        return
    end
    if not BridgeServer.ChargePlayer(source, total) then
        TriggerClientEvent('nex_hotels:client:notify', source, ('Not enough %s ($%d).'):format(Config.PaymentAccount, total), 'error')
        return
    end

    -- Persist with expiry. If insert fails (duplicate, FK gone), refund and bail.
    local expiresUnix = os.time() + days * 86400
    local ok, err = pcall(function()
        return MySQL.insert.await([[
            INSERT INTO nex_hotel_rentals (hotel_id, room_id, owner_identifier, expires_at)
            VALUES (?, ?, ?, FROM_UNIXTIME(?))
        ]], { hotelId, roomId, identifier, expiresUnix })
    end)
    if not ok then
        print(('[nex_hotels] Rental persist failed for %s: %s'):format(identifier, tostring(err)))
        BridgeServer.RefundPlayer(source, total)
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not save rental — refunded.', 'error')
        return
    end

    rentals[hotelId] = rentals[hotelId] or {}
    rentals[hotelId][roomId] = identifier
    identifierRental[identifier] = { hotelId = hotelId, roomId = roomId, expiresAt = expiresUnix }
    playerRental[source] = { hotelId = hotelId, roomId = roomId, expiresAt = expiresUnix }

    TriggerClientEvent('nex_hotels:client:setRental', source, hotelId, roomId, expiresUnix)
    TriggerClientEvent('nex_hotels:client:notify', source,
        ('Rented for %d day(s) — $%d. Walk to your room and press [E] to enter.'):format(days, total), 'success')
    broadcastOccupancy()
end)

-- Extend the current rental by `days` more days. Charges price × days.
RegisterNetEvent('nex_hotels:server:extend', function(days)
    local source = source
    local r = playerRental[source]; if not r then
        TriggerClientEvent('nex_hotels:client:notify', source, 'You have no active rental.', 'error'); return
    end
    local room = GetRoom(r.hotelId, r.roomId); if not room then return end

    days = clampDays(days)
    local total = (room.price or 0) * days

    local identifier = BridgeServer.GetIdentifier(source)
    if not identifier or not identifierRental[identifier] then
        TriggerClientEvent('nex_hotels:client:notify', source, 'No active rental on this character.', 'error'); return
    end

    if not BridgeServer.ChargePlayer(source, total) then
        TriggerClientEvent('nex_hotels:client:notify', source, ('Not enough %s ($%d).'):format(Config.PaymentAccount, total), 'error')
        return
    end

    local current = identifierRental[identifier].expiresAt or os.time()
    if current < os.time() then current = os.time() end  -- never extend from a past expiry
    local newExpires = current + days * 86400

    local ok, err = pcall(function()
        return MySQL.update.await(
            'UPDATE nex_hotel_rentals SET expires_at = FROM_UNIXTIME(?) WHERE owner_identifier = ?',
            { newExpires, identifier }
        )
    end)
    if not ok then
        print(('[nex_hotels] Extension persist failed for %s: %s'):format(identifier, tostring(err)))
        BridgeServer.RefundPlayer(source, total)
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not save extension — refunded.', 'error')
        return
    end

    identifierRental[identifier].expiresAt = newExpires
    playerRental[source].expiresAt = newExpires

    TriggerClientEvent('nex_hotels:client:setRental', source, r.hotelId, r.roomId, newExpires)
    TriggerClientEvent('nex_hotels:client:notify', source,
        ('Extended by %d day(s) — $%d.'):format(days, total), 'success')
end)

-- Player walks out of their room interior into the hallway.
-- Rental is preserved; this is just a teleport.
RegisterNetEvent('nex_hotels:server:leaveRoom', function()
    local source = source
    local r = playerRental[source]; if not r then return end
    local hotel = GetHotel(r.hotelId); if not hotel then return end
    local room  = GetRoom(r.hotelId, r.roomId); if not room or not room.entry then return end
    TriggerClientEvent('nex_hotels:client:exitToHallway', source, room.entry)
end)

RegisterNetEvent('nex_hotels:server:checkout', function()
    local source = source
    local r = playerRental[source]; if not r then return end
    local hotel = GetHotel(r.hotelId); if not hotel then return end

    local identifier = BridgeServer.GetIdentifier(source)

    -- Persistently delete the rental.
    if identifier then
        MySQL.update.await('DELETE FROM nex_hotel_rentals WHERE owner_identifier = ?', { identifier })
        identifierRental[identifier] = nil
    else
        -- No identifier? Wipe by hotel/room as a fallback.
        MySQL.update.await('DELETE FROM nex_hotel_rentals WHERE hotel_id = ? AND room_id = ?', { r.hotelId, r.roomId })
    end

    if rentals[r.hotelId] then rentals[r.hotelId][r.roomId] = nil end
    playerRental[source] = nil

    -- Manual checkout at the front desk = no teleport (player is already there).
    -- Forced checkouts (eviction / hotel deletion) still teleport — they pass exit coords.
    TriggerClientEvent('nex_hotels:client:clearRental', source, nil)
    broadcastOccupancy()
end)

--- Lets the client ask "is this me, and which stash should I open?"
lib.callback.register('nex_hotels:server:openStash', function(source, hotelId, roomId, kind)
    local r = playerRental[source]
    if not r or r.hotelId ~= hotelId or r.roomId ~= roomId then return false end
    local hotel = GetHotel(hotelId); local room = GetRoom(hotelId, roomId)
    if not hotel or not room then return false end
    if kind ~= 'storage' and kind ~= 'safe' then return false end
    if (kind == 'storage' and not room.storage) or (kind == 'safe' and not room.safe) then return false end
    return stashId(kind, hotelId, roomId)
end)

--- Validates the player can open this minibar; returns the shop name or false.
lib.callback.register('nex_hotels:server:openMinibar', function(source, hotelId, roomId)
    local r = playerRental[source]
    if not r or r.hotelId ~= hotelId or r.roomId ~= roomId then return false end
    local hotel = GetHotel(hotelId); local room = GetRoom(hotelId, roomId)
    if not hotel or not room or not room.minibar then return false end
    return minibarShopId(hotelId, roomId)
end)

AddEventHandler('playerDropped', function()
    -- Player keeps their room across disconnects — only drop the live session cache.
    -- `rentals` and `identifierRental` (and the DB row) stay intact so the room stays
    -- occupied and reattaches when they reconnect.
    playerRental[source] = nil
    pendingSyncQueue[source] = nil
end)

-- ─── Character switching (per-character rentals) ────────────
-- When a player loads a character, drop any stale rental cache for this source
-- and re-attach whatever the new character has in the DB. When they unload,
-- clear the cache + tell the client to drop UI (no teleport).

local function reattachRental(source)
    if not source or source == 0 then return end
    playerRental[source] = nil
    local identifier = BridgeServer.GetIdentifier(source)
    if identifier and identifierRental[identifier] then
        local r = identifierRental[identifier]
        playerRental[source] = { hotelId = r.hotelId, roomId = r.roomId, expiresAt = r.expiresAt }
        TriggerClientEvent('nex_hotels:client:setRental', source, r.hotelId, r.roomId, r.expiresAt)
    else
        TriggerClientEvent('nex_hotels:client:clearRental', source, nil)  -- nil exit = no teleport
    end
end

local function detachRental(source)
    if not source or source == 0 then return end
    playerRental[source] = nil
    TriggerClientEvent('nex_hotels:client:clearRental', source, nil)
end

AddEventHandler('qbx_core:server:onPlayerLoaded',  reattachRental)
AddEventHandler('qbx_core:server:onPlayerLogout',  detachRental)
AddEventHandler('QBCore:Server:OnPlayerLoaded',    reattachRental)
AddEventHandler('QBCore:Server:OnPlayerUnload',    detachRental)
AddEventHandler('esx:playerLoaded',                function(playerId) reattachRental(playerId) end)
AddEventHandler('ox:playerLoaded',                 function(playerId) reattachRental(playerId) end)

-- ─── ADMIN ───────────────────────────────────────────────────
-- /hoteladmin is gated by lib.addCommand `restricted` below; the admin UI is
-- the only thing that triggers the admin events, so no per-event re-check.

local function adminAces()
    local list = {}
    for _, g in ipairs(Config.AdminGroups or {}) do
        list[#list + 1] = 'group.' .. g
    end
    return list
end

lib.addCommand('hoteladmin', {
    help = 'Open the hotel admin panel',
    restricted = adminAces(),
}, function(source)
    TriggerClientEvent('nex_hotels:client:openAdmin', source, SnapshotForClient())
end)

RegisterNetEvent('nex_hotels:server:admin:createHotel', function(data)
    local source = source
    if not data or not data.name or not data.entrance or not data.exit then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Invalid hotel data.', 'error'); return
    end
    local id = CreateHotel(data)
    TriggerClientEvent('nex_hotels:client:notify', source, ('Created hotel "%s" (#%d).'):format(data.name, id or 0), 'success')
    broadcastSync()
end)

RegisterNetEvent('nex_hotels:server:admin:updateHotel', function(id, data)
    local source = source
    if UpdateHotel(id, data or {}) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteHotel', function(id)
    local source = source
    -- Snapshot the exit BEFORE deletion so we can teleport affected renters out.
    local hotelBefore = GetHotel(id)
    local exitCoords = hotelBefore and hotelBefore.exit or nil

    if DeleteHotel(id) then
        -- DB rows are dropped by FK CASCADE; clear the in-memory caches.
        if rentals[id] then
            for _, identifier in pairs(rentals[id]) do
                identifierRental[identifier] = nil
            end
            rentals[id] = nil
        end
        for src, r in pairs(playerRental) do
            if r.hotelId == id then
                playerRental[src] = nil
                TriggerClientEvent('nex_hotels:client:clearRental', src, exitCoords)
                TriggerClientEvent('nex_hotels:client:notify', src, 'Your hotel was removed by an admin.', 'warning')
            end
        end
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel deleted.', 'success')
        broadcastSync()
        broadcastOccupancy()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:createRoom', function(hotelId, data)
    local source = source
    if not data or not data.label or not (data.entry or data.door) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Invalid room data.', 'error'); return
    end
    local id = CreateRoom(hotelId, data)
    if id then
        local hotel = GetHotel(hotelId); local room = GetRoom(hotelId, id)
        if hotel and room then registerRoomStashes(hotel, room) end
        TriggerClientEvent('nex_hotels:client:notify', source, ('Created room "%s".'):format(data.label), 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found or invalid data.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:updateRoom', function(hotelId, roomId, data)
    local source = source
    if UpdateRoom(hotelId, roomId, data or {}) then
        -- (Re)register the room's stashes in case storage/safe coords were just set.
        -- ox_inventory:RegisterStash is idempotent — calling on an already-registered
        -- stash is a no-op, so it's safe to run on every update.
        local hotel = GetHotel(hotelId); local room = GetRoom(hotelId, roomId)
        if hotel and room then registerRoomStashes(hotel, room) end
        TriggerClientEvent('nex_hotels:client:notify', source, 'Room updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Room not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteRoom', function(hotelId, roomId)
    local source = source
    if DeleteRoom(hotelId, roomId) then
        -- DB rentals row is dropped by FK CASCADE; clear in-memory caches.
        if rentals[hotelId] and rentals[hotelId][roomId] then
            local identifier = rentals[hotelId][roomId]
            identifierRental[identifier] = nil
            rentals[hotelId][roomId] = nil
        end
        for src, r in pairs(playerRental) do
            if r.hotelId == hotelId and r.roomId == roomId then
                playerRental[src] = nil
                local h = GetHotel(hotelId)
                TriggerClientEvent('nex_hotels:client:clearRental', src, h and h.exit or nil)
            end
        end
        TriggerClientEvent('nex_hotels:client:notify', source, 'Room deleted.', 'success')
        broadcastSync()
        broadcastOccupancy()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Room not found.', 'error')
    end
end)

-- ─── Elevators ──────────────────────────────────────────────

RegisterNetEvent('nex_hotels:server:admin:createElevator', function(hotelId, name)
    local source = source
    local id = CreateElevator(hotelId, name)
    if id then
        TriggerClientEvent('nex_hotels:client:notify', source, ('Elevator "%s" created.'):format(name or 'Elevator'), 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:updateElevator', function(hotelId, elevId, name)
    local source = source
    if UpdateElevator(hotelId, elevId, name) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteElevator', function(hotelId, elevId)
    local source = source
    if DeleteElevator(hotelId, elevId) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator deleted.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:createStop', function(hotelId, elevId, data)
    local source = source
    local id = CreateStop(hotelId, elevId, data)
    if id then
        TriggerClientEvent('nex_hotels:client:notify', source, ('Stop "%s" added.'):format(data.label or 'Floor'), 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not add stop.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:updateStop', function(hotelId, elevId, stopId, data)
    local source = source
    if UpdateStop(hotelId, elevId, stopId, data or {}) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteStop', function(hotelId, elevId, stopId)
    local source = source
    if DeleteStop(hotelId, elevId, stopId) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop deleted.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop not found.', 'error')
    end
end)
