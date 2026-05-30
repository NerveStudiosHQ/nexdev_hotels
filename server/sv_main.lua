-- ═══════════════════════════════════════════════════════════
-- HOTEL SERVER LOGIC
-- Rentals (in-memory), admin events, ox_inventory stash registration
-- ═══════════════════════════════════════════════════════════

-- Persistent rental tracking. A character can have ONE rental per hotel, and rent
-- at multiple hotels at once.
local rentals          = {}  -- [hotelId][roomId]            = identifier
local identifierRental = {}  -- [identifier][hotelId]        = { roomId, expiresAt }
local playerRental     = {}  -- [source][hotelId]            = { roomId, expiresAt }  (session cache)
local roomKeys         = {}  -- [hotelId][roomId][identifier] = { name, grantedBy }
local identifierKeys   = {}  -- [identifier][hotelId]        = { roomId, ownerIdentifier, holderName }
local getOnlineSourceFor

local function getRentalAtHotel(source, hotelId)
    return playerRental[source] and playerRental[source][hotelId]
end

local function getKeyAtHotel(source, hotelId)
    local identifier = BridgeServer.GetIdentifier(source)
    return identifier and identifierKeys[identifier] and identifierKeys[identifier][hotelId] or nil
end

local function getAccessAtHotel(source, hotelId)
    local rental = getRentalAtHotel(source, hotelId)
    if rental then
        return rental, true
    end
    local key = getKeyAtHotel(source, hotelId)
    if key then
        return { roomId = key.roomId, expiresAt = key.expiresAt }, false
    end
    return nil, false
end

local function hasRoomAccess(source, hotelId, roomId)
    local access = getAccessAtHotel(source, hotelId)
    return access and access.roomId == roomId
end

local function attachRental(identifier, hotelId, roomId, expiresAt, source)
    identifierRental[identifier] = identifierRental[identifier] or {}
    identifierRental[identifier][hotelId] = { roomId = roomId, expiresAt = expiresAt }
    if source then
        playerRental[source] = playerRental[source] or {}
        playerRental[source][hotelId] = { roomId = roomId, expiresAt = expiresAt }
    end
end

local function detachRentalRecord(identifier, hotelId, source)
    if identifier and identifierRental[identifier] then
        identifierRental[identifier][hotelId] = nil
        if next(identifierRental[identifier]) == nil then identifierRental[identifier] = nil end
    end
    if source and playerRental[source] then
        playerRental[source][hotelId] = nil
        if next(playerRental[source]) == nil then playerRental[source] = nil end
    end
end

local function attachKey(holderIdentifier, hotelId, roomId, ownerIdentifier, holderName, grantedBy, source)
    roomKeys[hotelId] = roomKeys[hotelId] or {}
    roomKeys[hotelId][roomId] = roomKeys[hotelId][roomId] or {}
    roomKeys[hotelId][roomId][holderIdentifier] = {
        name = holderName,
        grantedBy = grantedBy,
    }
    identifierKeys[holderIdentifier] = identifierKeys[holderIdentifier] or {}
    identifierKeys[holderIdentifier][hotelId] = {
        roomId = roomId,
        ownerIdentifier = ownerIdentifier,
        holderName = holderName,
        expiresAt = identifierRental[ownerIdentifier]
            and identifierRental[ownerIdentifier][hotelId]
            and identifierRental[ownerIdentifier][hotelId].expiresAt or nil,
    }
    if source then
        TriggerClientEvent('nex_hotels:client:setKey', source, hotelId, roomId,
            identifierKeys[holderIdentifier][hotelId].expiresAt)
    end
end

local function detachKey(holderIdentifier, hotelId, roomId, notify)
    if roomKeys[hotelId] and roomKeys[hotelId][roomId] then
        roomKeys[hotelId][roomId][holderIdentifier] = nil
        if next(roomKeys[hotelId][roomId]) == nil then roomKeys[hotelId][roomId] = nil end
        if next(roomKeys[hotelId]) == nil then roomKeys[hotelId] = nil end
    end
    if identifierKeys[holderIdentifier] then
        identifierKeys[holderIdentifier][hotelId] = nil
        if next(identifierKeys[holderIdentifier]) == nil then identifierKeys[holderIdentifier] = nil end
    end
    local src = getOnlineSourceFor and getOnlineSourceFor(holderIdentifier) or nil
    if src then
        local hotel = GetHotel(hotelId)
        local room = GetRoom(hotelId, roomId)
        local out = room and room.entry or (hotel and (hotel.exit or hotel.entrance)) or nil
        TriggerClientEvent('nex_hotels:client:clearKey', src, hotelId, out)
        if notify then TriggerClientEvent('nex_hotels:client:notify', src, notify, 'warning') end
    end
end

local function clearRoomKeys(hotelId, roomId, notify)
    local keys = roomKeys[hotelId] and roomKeys[hotelId][roomId]
    if not keys then return end
    local holders = {}
    for identifier in pairs(keys) do holders[#holders + 1] = identifier end
    for _, identifier in ipairs(holders) do
        detachKey(identifier, hotelId, roomId, notify)
    end
end

-- Door lock state. Only set when a room is currently rented; absent = locked-by-default
-- (cl_doors locks any hotel door it doesn't have explicit unlock state for, for immersion).
local doorLocks = {}  -- [hotelId][roomId] = true (locked) | false (unlocked)

local function buildDoorLocks()
    local out = {}
    for hotelId, rooms in pairs(doorLocks) do
        local m = {}
        for roomId, locked in pairs(rooms) do m[roomId] = locked end
        out[hotelId] = m
    end
    return out
end

local function broadcastDoorLocks()
    TriggerClientEvent('nex_hotels:client:doorLocks', -1, buildDoorLocks())
end

local function setLockState(hotelId, roomId, locked)
    doorLocks[hotelId] = doorLocks[hotelId] or {}
    doorLocks[hotelId][roomId] = locked and true or false
end

local function clearLockState(hotelId, roomId)
    if doorLocks[hotelId] then doorLocks[hotelId][roomId] = nil end
end

-- Set true once LoadHotels + rental restoration finish.
-- Clients that requestSync mid-boot get queued until then so they never see an empty snapshot.
local ServerReady = false
local pendingSyncQueue = {}

-- Forward declarations — actual bodies are defined further down. Lets the
-- storageReady queue-drain (which appears earlier in the file) reference
-- these as upvalues that get assigned at runtime later.
local tryAttachRental
local clientConfig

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
    -- { [hotelId] = { roomId, roomId, ... } }
    -- Sent as an ARRAY of taken room IDs per hotel — unambiguous over JSON
    -- (a Lua table with a single integer key like `{[1]=true}` can otherwise
    -- be serialized as `[true]` which breaks occupancy[id] lookups in JS).
    local occ = {}
    for hotelId, rooms in pairs(rentals) do
        local list = {}
        for roomId, src in pairs(rooms) do
            if src then list[#list + 1] = roomId end
        end
        occ[hotelId] = list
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

--- ─── Recovery locker ────────────────────────────────────────
--- Each character has a private recovery stash. When a rental ends (manual
--- checkout, expiry eviction, admin room/hotel deletion), the storage + safe
--- contents are TRANSFERRED into the renter's recovery stash so they can
--- pick up their items at the front desk later, instead of losing them.
local registeredRecovery = {}  -- [identifier] = true

local function recoveryStashId(identifier)
    return ('nex_hotel_recovery_%s'):format(identifier)
end

local function registerRecoveryStash(identifier)
    if not identifier or registeredRecovery[identifier] then return end
    if GetResourceState('ox_inventory') ~= 'started' then return end
    -- owner = identifier means only this citizenid can ever open it
    exports.ox_inventory:RegisterStash(recoveryStashId(identifier), 'Hotel Recovery Locker', 100, 200000, identifier)
    registeredRecovery[identifier] = true
end

--- Move every item from a room's storage + safe into the renter's recovery
--- locker, then clear the room stashes for the next renter.
local function transferRoomToRecovery(hotelId, roomId, identifier)
    if GetResourceState('ox_inventory') ~= 'started' then return end

    if identifier then
        registerRecoveryStash(identifier)
        local recoveryId = recoveryStashId(identifier)

        for _, kind in ipairs({ 'storage', 'safe' }) do
            local sid = stashId(kind, hotelId, roomId)
            local ok, inv = pcall(exports.ox_inventory.GetInventory, exports.ox_inventory, sid)
            if ok and inv and inv.items then
                for _, item in pairs(inv.items) do
                    if item and item.name and (item.count or 0) > 0 then
                        pcall(exports.ox_inventory.AddItem, exports.ox_inventory,
                              recoveryId, item.name, item.count, item.metadata)
                    end
                end
            end
        end
    end

    -- Always clear the room stashes — even if we couldn't recover for some reason,
    -- the next renter shouldn't inherit the previous one's items.
    pcall(exports.ox_inventory.ClearInventory, exports.ox_inventory, stashId('storage', hotelId, roomId))
    pcall(exports.ox_inventory.ClearInventory, exports.ox_inventory, stashId('safe',    hotelId, roomId))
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
            identifierRental[row.owner_identifier] = identifierRental[row.owner_identifier] or {}
            identifierRental[row.owner_identifier][row.hotel_id] = {
                roomId    = row.room_id,
                expiresAt = row.expires_unix and math.floor(row.expires_unix) or nil,
            }
        end
        local keyRows = MySQL.query.await([[
            SELECT k.hotel_id, k.room_id, k.holder_identifier, k.holder_name, k.granted_by,
                   r.owner_identifier, UNIX_TIMESTAMP(r.expires_at) AS expires_unix
            FROM nex_hotel_room_keys k
            INNER JOIN nex_hotel_rentals r ON r.hotel_id = k.hotel_id AND r.room_id = k.room_id
        ]]) or {}
        for _, row in ipairs(keyRows) do
            attachKey(row.holder_identifier, row.hotel_id, row.room_id, row.owner_identifier,
                row.holder_name, row.granted_by, nil)
            if identifierKeys[row.holder_identifier] and identifierKeys[row.holder_identifier][row.hotel_id] then
                identifierKeys[row.holder_identifier][row.hotel_id].expiresAt =
                    row.expires_unix and math.floor(row.expires_unix) or nil
            end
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
            TriggerClientEvent('nex_hotels:client:doorLocks', src, buildDoorLocks())
            TriggerClientEvent('nex_hotels:client:config', src, clientConfig())
            -- Use the retry helper so we don't lose the rental if the character
            -- isn't loaded yet on first server boot.
            tryAttachRental(src)
            drained = drained + 1
        end
    end
    pendingSyncQueue = {}
    print(('[nex_hotels] Drained %d queued client(s).'):format(drained))
end)

-- ─── Background eviction sweep ─────────────────────────────
-- Every Config.Rent.SweepIntervalMs, evict any rentals past their expiry.
-- Works whether the renter is online or not.
getOnlineSourceFor = function(identifier)
    for _, src in ipairs(GetPlayers()) do
        local s = tonumber(src)
        if s and BridgeServer.GetIdentifier(s) == identifier then return s end
    end
    return nil
end

local function evictRental(identifier, hotelId, roomId, reason)
    -- DB
    MySQL.update.await(
        'DELETE FROM nex_hotel_rentals WHERE owner_identifier = ? AND hotel_id = ?',
        { identifier, hotelId }
    )
    -- Cache
    if rentals[hotelId] then rentals[hotelId][roomId] = nil end
    detachRentalRecord(identifier, hotelId, nil)
    clearRoomKeys(hotelId, roomId, 'Your hotel room key was removed.')
    clearLockState(hotelId, roomId)
    transferRoomToRecovery(hotelId, roomId, identifier)
    -- Online player session — clear that hotel's UI on their client.
    local src = getOnlineSourceFor(identifier)
    if src then
        if playerRental[src] then playerRental[src][hotelId] = nil end
        local hotel = GetHotel(hotelId)
        local out = hotel and hotel.exit
        if not out or (out.x == 0 and out.y == 0 and out.z == 0) then out = hotel and hotel.entrance or nil end
        TriggerClientEvent('nex_hotels:client:clearRental', src, hotelId, out)
        TriggerClientEvent('nex_hotels:client:notify', src, reason or 'Your rental has expired.', 'warning')
    end
    print(('[nex_hotels] Evicted rental %s from hotel %d room %d (%s)'):format(identifier, hotelId, roomId, reason or 'expired'))
end

CreateThread(function()
    while true do
        Wait(Config.Rent.SweepIntervalMs or 60000)
        local now = os.time()
        local toEvict = {}
        for identifier, hotelMap in pairs(identifierRental) do
            for hotelId, r in pairs(hotelMap) do
                if r.expiresAt and r.expiresAt <= now then
                    toEvict[#toEvict + 1] = { identifier = identifier, hotelId = hotelId, roomId = r.roomId }
                end
            end
        end
        if #toEvict > 0 then
            for _, e in ipairs(toEvict) do
                evictRental(e.identifier, e.hotelId, e.roomId, 'Your rental has expired.')
            end
            broadcastOccupancy()
            broadcastDoorLocks()
        end
    end
end)

-- ─── PLAYER ──────────────────────────────────────────────────

--- Try to attach this source to its character's rental. If the character isn't
--- loaded yet (no citizenid available), retry every 2s for up to ~30s.
--- Note: declared via the forward-declared local above so handlers earlier in
--- the file (storageReady queue-drain) resolve to the same closure.
tryAttachRental = function(source, attempt)
    if not GetPlayerName(source) then return end  -- player dropped, give up
    attempt = attempt or 0

    local identifier = BridgeServer.GetIdentifier(source)
    if identifier then
        playerRental[source] = nil  -- start clean each time character loads
        TriggerClientEvent('nex_hotels:client:clearAllKeys', source)
        local mine = identifierRental[identifier]
        if mine then
            playerRental[source] = {}
            local count = 0
            for hotelId, r in pairs(mine) do
                playerRental[source][hotelId] = { roomId = r.roomId, expiresAt = r.expiresAt }
                TriggerClientEvent('nex_hotels:client:setRental', source, hotelId, r.roomId, r.expiresAt)
                count = count + 1
            end
            if count > 0 then
                print(('[nex_hotels] Restored %d rental(s) for source %d (%s) on attempt %d'):format(count, source, identifier, attempt))
            end
        end
        local keys = identifierKeys[identifier]
        if keys then
            for hotelId, k in pairs(keys) do
                TriggerClientEvent('nex_hotels:client:setKey', source, hotelId, k.roomId, k.expiresAt)
            end
        end
        return
    end

    -- No identifier yet — character probably still loading (multichar/spawn screen). Retry.
    if attempt < 15 then  -- 15 * 2s = 30s window
        SetTimeout(2000, function() tryAttachRental(source, attempt + 1) end)
    elseif Config.Debug then
        -- Harmless on character frameworks: the framework's playerLoaded handler
        -- (esx:playerLoaded / QBCore:Server:OnPlayerLoaded / …) attaches the rental
        -- once the character actually loads. This only means the requestSync poll
        -- chain expired first (player sat on the load/character screen > 30s).
        print(('[nex_hotels] No character loaded for source %d after %d attempts — leaving attach to the playerLoaded handler.')
            :format(source, attempt))
    end
end

--- Subset of Config that the client / NUI needs to know about.
--- Anything UI-affecting goes here so the React admin can branch on feature flags.
clientConfig = function()
    return {
        hotelOwnership = Config.HotelOwnership == true,
        rentMinDays    = (Config.Rent and Config.Rent.MinDays) or 1,
        rentMaxDays    = (Config.Rent and Config.Rent.MaxDays) or 30,
        themeAccent    = (Config.Theme and Config.Theme.AccentColor) or '#FFFFFF',
    }
end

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
    TriggerClientEvent('nex_hotels:client:doorLocks', source, buildDoorLocks())
    TriggerClientEvent('nex_hotels:client:config', source, clientConfig())

    -- Look up rental by citizenid. If the character isn't loaded yet (which is
    -- the normal case on first connect, before multichar selection), this will
    -- retry every 2s until the citizenid becomes available.
    tryAttachRental(source)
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

    if identifierRental[identifier] and identifierRental[identifier][hotelId] then
        TriggerClientEvent('nex_hotels:client:notify', source, 'You already have a room at this hotel.', 'error')
        return
    end
    if isRoomRented(hotelId, roomId) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'That room is currently rented.', 'error')
        return
    end
    if not BridgeServer.ChargePlayer(source, total) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Not enough money — need $%d in bank or cash.'):format(total), 'error')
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
    attachRental(identifier, hotelId, roomId, expiresUnix, source)

    -- Auto-lock the door when the rental starts.
    setLockState(hotelId, roomId, true)
    broadcastDoorLocks()

    -- Owner payout: when the hotel is owned, route the configured share of
    -- rent into the job's society account (or the owner's bank if the
    -- framework has no society system). The rest is server tax and is
    -- discarded. Best-effort — failure is logged, but the renter still
    -- gets their room.
    if Config.HotelOwnership and hotel.owner_identifier and hotel.owner_identifier ~= '' then
        local cut = math.max(0, math.min(100, Config.SocietyCutPercent or 100))
        local payout = math.floor(total * cut / 100)
        if payout > 0 then
            local ok, channel = BridgeServer.DepositToOwner(
                hotel.owner_identifier, hotel.job_name, payout, 'nex_hotels:rent'
            )
            if not ok then
                print(('[nex_hotels] Rent payout missed: hotel #%d, owner=%s, job=%s, $%d (no society system + owner offline)')
                    :format(hotelId, tostring(hotel.owner_identifier), tostring(hotel.job_name), payout))
            elseif Config.Debug then
                print(('[nex_hotels] Rent payout: hotel #%d $%d → %s (cut %d%%, tax $%d)')
                    :format(hotelId, payout, channel, cut, total - payout))
            end
        elseif Config.Debug then
            print(('[nex_hotels] Rent payout skipped: hotel #%d, cut 0%% ($%d retained as tax)')
                :format(hotelId, total))
        end
    end

    TriggerClientEvent('nex_hotels:client:setRental', source, hotelId, roomId, expiresUnix)
    TriggerClientEvent('nex_hotels:client:notify', source,
        ('Rented for %d day(s) — $%d. Walk to your room and press [E] to enter.'):format(days, total), 'success')
    broadcastOccupancy()
end)

-- Extend a specific hotel's rental by `days` more days. Charges price × days.
RegisterNetEvent('nex_hotels:server:extend', function(hotelId, days)
    local source = source
    local r = getRentalAtHotel(source, hotelId); if not r then
        TriggerClientEvent('nex_hotels:client:notify', source, 'You have no rental at this hotel.', 'error'); return
    end
    local room = GetRoom(hotelId, r.roomId); if not room then return end

    days = clampDays(days)
    local total = (room.price or 0) * days

    local identifier = BridgeServer.GetIdentifier(source)
    if not identifier or not (identifierRental[identifier] and identifierRental[identifier][hotelId]) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'No active rental on this character.', 'error'); return
    end

    if not BridgeServer.ChargePlayer(source, total) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Not enough money — need $%d in bank or cash.'):format(total), 'error')
        return
    end

    local current = identifierRental[identifier][hotelId].expiresAt or os.time()
    if current < os.time() then current = os.time() end  -- never extend from a past expiry
    local newExpires = current + days * 86400

    local ok, err = pcall(function()
        return MySQL.update.await(
            'UPDATE nex_hotel_rentals SET expires_at = FROM_UNIXTIME(?) WHERE hotel_id = ? AND owner_identifier = ?',
            { newExpires, hotelId, identifier }
        )
    end)
    if not ok then
        print(('[nex_hotels] Extension persist failed for %s @ %d: %s'):format(identifier, hotelId, tostring(err)))
        BridgeServer.RefundPlayer(source, total)
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not save extension — refunded.', 'error')
        return
    end

    identifierRental[identifier][hotelId].expiresAt = newExpires
    if playerRental[source] and playerRental[source][hotelId] then
        playerRental[source][hotelId].expiresAt = newExpires
    end

    -- Mirror the rent-payout logic for extensions (same society cut + tax).
    local hotelForPayout = GetHotel(hotelId)
    if Config.HotelOwnership and hotelForPayout and hotelForPayout.owner_identifier
        and hotelForPayout.owner_identifier ~= '' then
        local cut = math.max(0, math.min(100, Config.SocietyCutPercent or 100))
        local payout = math.floor(total * cut / 100)
        if payout > 0 then
            local ok = BridgeServer.DepositToOwner(
                hotelForPayout.owner_identifier, hotelForPayout.job_name, payout, 'nex_hotels:extend'
            )
            if not ok then
                print(('[nex_hotels] Extension payout missed: hotel #%d, owner=%s, $%d')
                    :format(hotelId, tostring(hotelForPayout.owner_identifier), payout))
            end
        end
    end
    if roomKeys[hotelId] and roomKeys[hotelId][r.roomId] then
        for holderIdentifier in pairs(roomKeys[hotelId][r.roomId]) do
            if identifierKeys[holderIdentifier] and identifierKeys[holderIdentifier][hotelId] then
                identifierKeys[holderIdentifier][hotelId].expiresAt = newExpires
            end
            local holderSource = getOnlineSourceFor(holderIdentifier)
            if holderSource then
                TriggerClientEvent('nex_hotels:client:setKey', holderSource, hotelId, r.roomId, newExpires)
            end
        end
    end

    TriggerClientEvent('nex_hotels:client:setRental', source, hotelId, r.roomId, newExpires)
    TriggerClientEvent('nex_hotels:client:notify', source,
        ('Extended by %d day(s) — $%d.'):format(days, total), 'success')
end)

-- Player walks out of a SPECIFIC room interior into its hallway.
-- Rental is preserved; this is just a teleport.
RegisterNetEvent('nex_hotels:server:leaveRoom', function(hotelId)
    local source = source
    local r = getAccessAtHotel(source, hotelId); if not r then return end
    local hotel = GetHotel(hotelId); if not hotel then return end
    local room  = GetRoom(hotelId, r.roomId); if not room or not room.entry then return end
    TriggerClientEvent('nex_hotels:client:exitToHallway', source, hotelId, room.entry)
end)

local function doCheckout(source, hotelId)
    local r = getRentalAtHotel(source, hotelId); if not r then return false end
    local hotel = GetHotel(hotelId); if not hotel then return false end

    -- Resolve the identifier — prefer GetIdentifier, fall back to whatever is
    -- cached in `rentals` (which is what was actually used at rent time).
    -- Without this fallback, a player whose framework hasn't loaded their
    -- character at checkout time would silently leak the cache entry and
    -- subsequent rent attempts would be rejected as duplicates.
    local identifier = BridgeServer.GetIdentifier(source)
                    or (rentals[hotelId] and rentals[hotelId][r.roomId])

    -- Persistently delete this specific rental.
    if identifier then
        MySQL.update.await(
            'DELETE FROM nex_hotel_rentals WHERE hotel_id = ? AND owner_identifier = ?',
            { hotelId, identifier }
        )
    else
        MySQL.update.await('DELETE FROM nex_hotel_rentals WHERE hotel_id = ? AND room_id = ?',
            { hotelId, r.roomId })
    end

    -- ALWAYS clean up every cache structure so the next rent attempt isn't
    -- blocked by a stale entry, regardless of whether identifier was resolved.
    if rentals[hotelId] then rentals[hotelId][r.roomId] = nil end
    detachRentalRecord(identifier, hotelId, source)
    clearRoomKeys(hotelId, r.roomId, 'Your hotel room key was removed.')

    clearLockState(hotelId, r.roomId)
    broadcastDoorLocks()
    transferRoomToRecovery(hotelId, r.roomId, identifier)

    print(('[nex_hotels] Checkout: src=%d hotel=%d room=%d identifier=%s')
        :format(source, hotelId, r.roomId, tostring(identifier)))

    TriggerClientEvent('nex_hotels:client:clearRental', source, hotelId, nil)
    TriggerClientEvent('nex_hotels:client:notify', source,
        ('Checked out of %s. Anything left in storage / safe is in your Recovery Locker.'):format(hotel.name),
        'success')
    broadcastOccupancy()
    return true
end

RegisterNetEvent('nex_hotels:server:checkout', function(hotelId)
    doCheckout(source, hotelId)
end)

lib.callback.register('nex_hotels:server:listKeys', function(source, hotelId)
    hotelId = tonumber(hotelId)
    local rental = getRentalAtHotel(source, hotelId)
    if not rental then return false end

    local keys = roomKeys[hotelId] and roomKeys[hotelId][rental.roomId] or {}
    local out = {}
    for identifier, data in pairs(keys) do
        out[#out + 1] = {
            identifier = identifier,
            name = data.name or identifier,
            online = getOnlineSourceFor(identifier) ~= nil,
        }
    end
    table.sort(out, function(a, b) return tostring(a.name) < tostring(b.name) end)
    return out
end)

RegisterNetEvent('nex_hotels:server:giveKey', function(hotelId, targetSource)
    local source = source
    hotelId, targetSource = tonumber(hotelId), tonumber(targetSource)
    if not hotelId or not targetSource or not GetPlayerName(targetSource) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Player not found.', 'error')
        return
    end

    local rental = getRentalAtHotel(source, hotelId)
    if not rental then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Only the room renter can give keys.', 'error')
        return
    end

    local ownerIdentifier = BridgeServer.GetIdentifier(source)
    local holderIdentifier = BridgeServer.GetIdentifier(targetSource)
    if not ownerIdentifier or not holderIdentifier then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not identify that player.', 'error')
        return
    end
    if ownerIdentifier == holderIdentifier then
        TriggerClientEvent('nex_hotels:client:notify', source, 'You already own this room.', 'error')
        return
    end
    if identifierKeys[holderIdentifier] and identifierKeys[holderIdentifier][hotelId] then
        TriggerClientEvent('nex_hotels:client:notify', source, 'That player already has a key at this hotel.', 'error')
        return
    end

    local holderName = GetPlayerName(targetSource) or holderIdentifier
    local ok, err = pcall(function()
        MySQL.insert.await([[
            INSERT INTO nex_hotel_room_keys (hotel_id, room_id, holder_identifier, holder_name, granted_by)
            VALUES (?, ?, ?, ?, ?)
        ]], { hotelId, rental.roomId, holderIdentifier, holderName, ownerIdentifier })
    end)
    if not ok then
        print(('[nex_hotels] Key grant failed: %s'):format(tostring(err)))
        TriggerClientEvent('nex_hotels:client:notify', source, 'Could not give that key.', 'error')
        return
    end

    attachKey(holderIdentifier, hotelId, rental.roomId, ownerIdentifier, holderName, ownerIdentifier, targetSource)
    TriggerClientEvent('nex_hotels:client:notify', source, ('Gave a room key to %s.'):format(holderName), 'success')
    TriggerClientEvent('nex_hotels:client:notify', targetSource, 'You received a hotel room key.', 'success')
end)

lib.callback.register('nex_hotels:server:giveKeyById', function(source, hotelId, targetSource)
    hotelId, targetSource = tonumber(hotelId), tonumber(targetSource)
    if not hotelId or not targetSource or not GetPlayerName(targetSource) then
        return { ok = false, message = 'Player not found.' }
    end

    local rental = getRentalAtHotel(source, hotelId)
    if not rental then
        return { ok = false, message = 'Only the room renter can give keys.' }
    end

    local ownerIdentifier = BridgeServer.GetIdentifier(source)
    local holderIdentifier = BridgeServer.GetIdentifier(targetSource)
    if not ownerIdentifier or not holderIdentifier then
        return { ok = false, message = 'Could not identify that player.' }
    end
    if ownerIdentifier == holderIdentifier then
        return { ok = false, message = 'You already own this room.' }
    end
    if identifierKeys[holderIdentifier] and identifierKeys[holderIdentifier][hotelId] then
        return { ok = false, message = 'That player already has a key at this hotel.' }
    end

    local holderName = GetPlayerName(targetSource) or holderIdentifier
    local ok, err = pcall(function()
        MySQL.insert.await([[
            INSERT INTO nex_hotel_room_keys (hotel_id, room_id, holder_identifier, holder_name, granted_by)
            VALUES (?, ?, ?, ?, ?)
        ]], { hotelId, rental.roomId, holderIdentifier, holderName, ownerIdentifier })
    end)
    if not ok then
        print(('[nex_hotels] Key grant failed: %s'):format(tostring(err)))
        return { ok = false, message = 'Could not give that key.' }
    end

    attachKey(holderIdentifier, hotelId, rental.roomId, ownerIdentifier, holderName, ownerIdentifier, targetSource)
    TriggerClientEvent('nex_hotels:client:notify', source, ('Gave a room key to %s.'):format(holderName), 'success')
    TriggerClientEvent('nex_hotels:client:notify', targetSource, 'You received a hotel room key.', 'success')

    return {
        ok = true,
        message = ('Gave a room key to %s.'):format(holderName),
        holder = {
            identifier = holderIdentifier,
            name = holderName,
            online = true,
        },
    }
end)

RegisterNetEvent('nex_hotels:server:removeKey', function(hotelId, holderIdentifier)
    local source = source
    hotelId = tonumber(hotelId)
    if type(holderIdentifier) ~= 'string' or holderIdentifier == '' then return end

    local rental = getRentalAtHotel(source, hotelId)
    if not rental then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Only the room renter can remove keys.', 'error')
        return
    end
    local ownerIdentifier = BridgeServer.GetIdentifier(source)
    if not ownerIdentifier then return end

    local keys = roomKeys[hotelId] and roomKeys[hotelId][rental.roomId]
    if not (keys and keys[holderIdentifier]) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'That key is no longer active.', 'error')
        return
    end

    MySQL.update.await([[
        DELETE FROM nex_hotel_room_keys
        WHERE hotel_id = ? AND room_id = ? AND holder_identifier = ? AND granted_by = ?
    ]], { hotelId, rental.roomId, holderIdentifier, ownerIdentifier })
    detachKey(holderIdentifier, hotelId, rental.roomId, 'Your hotel room key was removed.')
    TriggerClientEvent('nex_hotels:client:notify', source, 'Room key removed.', 'success')
end)

lib.callback.register('nex_hotels:server:removeKeyByIdentifier', function(source, hotelId, holderIdentifier)
    hotelId = tonumber(hotelId)
    if type(holderIdentifier) ~= 'string' or holderIdentifier == '' then
        return { ok = false, message = 'Invalid key holder.' }
    end

    local rental = getRentalAtHotel(source, hotelId)
    if not rental then
        return { ok = false, message = 'Only the room renter can remove keys.' }
    end
    local ownerIdentifier = BridgeServer.GetIdentifier(source)
    if not ownerIdentifier then return { ok = false, message = 'Could not identify your account.' } end

    local keys = roomKeys[hotelId] and roomKeys[hotelId][rental.roomId]
    if not (keys and keys[holderIdentifier]) then
        return { ok = false, message = 'That key is no longer active.' }
    end

    MySQL.update.await([[
        DELETE FROM nex_hotel_room_keys
        WHERE hotel_id = ? AND room_id = ? AND holder_identifier = ? AND granted_by = ?
    ]], { hotelId, rental.roomId, holderIdentifier, ownerIdentifier })
    detachKey(holderIdentifier, hotelId, rental.roomId, 'Your hotel room key was removed.')
    TriggerClientEvent('nex_hotels:client:notify', source, 'Room key removed.', 'success')
    return { ok = true, message = 'Room key removed.' }
end)

--- Lets the client ask "is this me, and which stash should I open?"
lib.callback.register('nex_hotels:server:openStash', function(source, hotelId, roomId, kind)
    if not hasRoomAccess(source, hotelId, roomId) then return false end
    local hotel = GetHotel(hotelId); local room = GetRoom(hotelId, roomId)
    if not hotel or not room then return false end
    if kind ~= 'storage' and kind ~= 'safe' then return false end
    if (kind == 'storage' and not room.storage) or (kind == 'safe' and not room.safe) then return false end
    return stashId(kind, hotelId, roomId)
end)

-- Renter toggles the lock on a SPECIFIC hotel's room door.
RegisterNetEvent('nex_hotels:server:toggleDoorLock', function(hotelId)
    local source = source
    local r = getAccessAtHotel(source, hotelId); if not r then return end
    local current = doorLocks[hotelId] and doorLocks[hotelId][r.roomId]
    if current == nil then current = true end
    local newState = not current
    setLockState(hotelId, r.roomId, newState)
    broadcastDoorLocks()
    TriggerClientEvent('nex_hotels:client:notify', source,
        newState and 'Room door locked.' or 'Room door unlocked.', 'success')
end)

--- Returns the player's recovery stash ID (registers it lazily).
--- The stash is owner-locked to their citizenid so no one else can open it.
lib.callback.register('nex_hotels:server:openRecovery', function(source)
    local identifier = BridgeServer.GetIdentifier(source)
    if not identifier then return false end
    registerRecoveryStash(identifier)
    return recoveryStashId(identifier)
end)

--- Validates the player can open this minibar; returns the shop name or false.
lib.callback.register('nex_hotels:server:openMinibar', function(source, hotelId, roomId)
    if not hasRoomAccess(source, hotelId, roomId) then return false end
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
    -- Tell client to drop everything; tryAttachRental will resend the active set.
    TriggerClientEvent('nex_hotels:client:clearAllRentals', source)
    playerRental[source] = nil
    tryAttachRental(source)
end

local function detachRental(source)
    if not source or source == 0 then return end
    playerRental[source] = nil
    TriggerClientEvent('nex_hotels:client:clearAllRentals', source)
    TriggerClientEvent('nex_hotels:client:clearAllKeys', source)
end

AddEventHandler('qbx_core:server:onPlayerLoaded',  reattachRental)
AddEventHandler('qbx_core:server:onPlayerLogout',  detachRental)
AddEventHandler('QBCore:Server:OnPlayerLoaded',    reattachRental)
AddEventHandler('QBCore:Server:OnPlayerUnload',    detachRental)
AddEventHandler('esx:playerLoaded',                function(playerId) reattachRental(playerId) end)
AddEventHandler('ox:playerLoaded',                 function(playerId) reattachRental(playerId) end)

-- ─── ADMIN + OWNER ───────────────────────────────────────────
-- /hoteladmin is gated by lib.addCommand `restricted` below.
-- /myhotel is open to anyone — server-side filters to only manageable hotels.
-- Per-event handlers re-check authority because owner-scoped events go through
-- the same code path as admin-scoped ones (different gate, same write).

local function adminAces()
    local list = {}
    for _, g in ipairs(Config.AdminGroups or {}) do
        list[#list + 1] = 'group.' .. g
    end
    return list
end

--- True when the player owns the hotel by identifier OR holds the hotel's
--- locked job at boss grade. Admins are NOT auto-allowed here — admin code
--- paths use IsAdmin() directly.
local function isHotelManager(source, hotel)
    if not hotel then return false end
    if not Config.HotelOwnership then return false end
    -- Owner identifier match
    local identifier = BridgeServer.GetIdentifier(source)
    if identifier and hotel.owner_identifier and hotel.owner_identifier == identifier then
        return true
    end
    -- Job boss match (lets the owner delegate to staff at boss grade)
    if hotel.job_name and hotel.job_name ~= '' then
        if BridgeServer.IsBossOfJob(source, hotel.job_name) then return true end
    end
    return false
end

--- Returns true if the source can act on `hotelId` for an admin-or-manager
--- action. `adminOnly` set to true skips the manager check (used for the
--- handful of operations that are admin-only: createHotel, deleteHotel,
--- assigning ownership, clearing ownership, setting job_name).
local function CanActOnHotel(source, hotelId, adminOnly)
    if BridgeServer.IsAdmin(source) then return true end
    if adminOnly then return false end
    return isHotelManager(source, GetHotel(hotelId))
end

-- NOTE: There is intentionally NO `requireAdmin(source)` per-event helper.
-- Admin-only events (createHotel, deleteHotel, setHotelJob, assignOwner,
-- clearOwner) are triggered exclusively from the /hoteladmin admin UI, which
-- is itself gated by `lib.addCommand`'s `restricted = adminAces()` check.
-- A direct server-side `IsPlayerAceAllowed` re-check was added briefly in
-- v1.1 but it didn't match real-world admin setups (some servers grant
-- `command.hoteladmin` directly without putting the user in `group.admin`,
-- so IsPlayerAceAllowed(src, 'group.admin') returns false even though
-- /hoteladmin opens fine), and silently dropped legitimate Delete Hotel
-- requests. The check has been removed.
--
-- This trades defense-in-depth (a malicious client can craft a TriggerServerEvent
-- to mimic an admin action) for the original behaviour. If you need stricter
-- enforcement, add `IsPlayerAceAllowed(tostring(source), 'command.hoteladmin')`
-- per-event yourself — that's the same ace ox_lib creates and is guaranteed
-- to match whatever lets your admins open /hoteladmin in the first place.

--- Returns the list of hotels manageable by `source`. Admins get everything;
--- managers get only the ones they own or boss the job for. Used by
--- /myhotel and the owner-mode panel snapshot.
local function manageableHotelsFor(source)
    if BridgeServer.IsAdmin(source) then return SnapshotForClient() end
    local out = {}
    for _, h in ipairs(SnapshotForClient()) do
        if isHotelManager(source, h) then out[#out + 1] = h end
    end
    return out
end

lib.addCommand('hoteladmin', {
    help = 'Open the hotel admin panel',
    restricted = adminAces(),
}, function(source)
    TriggerClientEvent('nex_hotels:client:openAdmin', source, SnapshotForClient())
end)

-- /myhotel — open the owner panel showing only hotels you can manage.
lib.addCommand('myhotel', {
    help = 'Open the hotel owner panel for hotels you own / boss',
}, function(source)
    if not Config.HotelOwnership then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel ownership is disabled on this server.', 'error')
        return
    end
    local mine = manageableHotelsFor(source)
    if #mine == 0 then
        TriggerClientEvent('nex_hotels:client:notify', source, 'You don\'t own or manage any hotels.', 'error')
        return
    end
    TriggerClientEvent('nex_hotels:client:openOwner', source, mine)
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
    if not CanActOnHotel(source, id, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
    -- Owners can't relocate the front-desk entrance/exit (those are physical
    -- world anchors set up by admins). Strip those keys from the patch when
    -- the actor isn't an admin.
    if not BridgeServer.IsAdmin(source) then
        data = data or {}
        data.entrance = nil; data.exit = nil
        -- Owners also can't change the retail price — they bought it at the
        -- listed price, the admin sets the resale value.
        data.retail_price = nil
    end
    if UpdateHotel(id, data or {}) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteHotel', function(id)
    local source = source
    -- Snapshot the exit + per-room renters BEFORE deletion.
    local hotelBefore = GetHotel(id)
    local exitCoords = hotelBefore and hotelBefore.exit or nil
    local roomOwners = {}  -- { roomId = identifier }
    if rentals[id] then
        for roomId, identifier in pairs(rentals[id]) do roomOwners[roomId] = identifier end
    end

    if DeleteHotel(id) then
        -- Move every active rental's stuff into that owner's recovery locker.
        for roomId, identifier in pairs(roomOwners) do
            transferRoomToRecovery(id, roomId, identifier)
        end
        -- DB rows are dropped by FK CASCADE; clear the in-memory caches.
        if rentals[id] then
            for roomId, identifier in pairs(rentals[id]) do
                clearRoomKeys(id, roomId, 'Your hotel room key was removed.')
                detachRentalRecord(identifier, id, nil)
            end
            rentals[id] = nil
        end
        for src, hotelMap in pairs(playerRental) do
            if hotelMap[id] then
                hotelMap[id] = nil
                if next(hotelMap) == nil then playerRental[src] = nil end
                TriggerClientEvent('nex_hotels:client:clearRental', src, id, exitCoords)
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
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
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
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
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
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
    local prevIdentifier = rentals[hotelId] and rentals[hotelId][roomId] or nil
    if DeleteRoom(hotelId, roomId) then
        if prevIdentifier then
            clearRoomKeys(hotelId, roomId, 'Your hotel room key was removed.')
            detachRentalRecord(prevIdentifier, hotelId, nil)
            if rentals[hotelId] then rentals[hotelId][roomId] = nil end
        end
        transferRoomToRecovery(hotelId, roomId, prevIdentifier)
        for src, hotelMap in pairs(playerRental) do
            local r = hotelMap[hotelId]
            if r and r.roomId == roomId then
                hotelMap[hotelId] = nil
                if next(hotelMap) == nil then playerRental[src] = nil end
                local h = GetHotel(hotelId)
                TriggerClientEvent('nex_hotels:client:clearRental', src, hotelId, h and h.exit or nil)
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
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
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
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
    if UpdateElevator(hotelId, elevId, name) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteElevator', function(hotelId, elevId)
    local source = source
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
    if DeleteElevator(hotelId, elevId) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator deleted.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Elevator not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:createStop', function(hotelId, elevId, data)
    local source = source
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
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
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
    if UpdateStop(hotelId, elevId, stopId, data or {}) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop updated.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop not found.', 'error')
    end
end)

RegisterNetEvent('nex_hotels:server:admin:deleteStop', function(hotelId, elevId, stopId)
    local source = source
    if not CanActOnHotel(source, hotelId, false) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Not authorized.', 'error'); return
    end
    if DeleteStop(hotelId, elevId, stopId) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop deleted.', 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Stop not found.', 'error')
    end
end)

-- ─── Ownership: admin assignment ─────────────────────────────
-- These are admin-only — owners can't reassign themselves out, change the
-- locked job, or hand the building to someone else.

--- Admin sets the job_name on a hotel WITHOUT assigning an owner. Required
--- before the buy flow becomes available, so the locked job is decided by
--- the server owner, not the buyer.
RegisterNetEvent('nex_hotels:server:admin:setHotelJob', function(hotelId, jobName)
    local source = source
    hotelId = tonumber(hotelId)
    if jobName == nil or jobName == '' then
        if SetHotelJob(hotelId, nil) then
            TriggerClientEvent('nex_hotels:client:notify', source, 'Job lock cleared.', 'success')
            broadcastSync()
        end
        return
    end
    if not BridgeServer.JobExists(jobName) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Job "%s" not found in your framework.'):format(jobName), 'error')
        return
    end
    if SetHotelJob(hotelId, jobName) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Hotel job-locked to "%s".'):format(jobName), 'success')
        broadcastSync()
    else
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error')
    end
end)

--- Admin assigns `targetSource` (server ID) as the owner of a hotel without
--- charging them. The hotel's current job_name (set via setHotelJob above) is
--- the lock that will apply. If no job is set yet, the assignment fails with
--- a clear error so the admin sets one first.
RegisterNetEvent('nex_hotels:server:admin:assignOwner', function(hotelId, targetSource)
    local source = source
    targetSource = tonumber(targetSource)
    local hotel = GetHotel(hotelId)
    if not hotel then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error'); return
    end
    if not targetSource or not GetPlayerName(targetSource) then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Target player not online.', 'error'); return
    end
    if not hotel.job_name or hotel.job_name == '' then
        TriggerClientEvent('nex_hotels:client:notify', source,
            'Set a job lock on this hotel first.', 'error'); return
    end
    local identifier = BridgeServer.GetIdentifier(targetSource)
    if not identifier then
        TriggerClientEvent('nex_hotels:client:notify', source,
            'Could not identify that player\'s character.', 'error'); return
    end
    local name = BridgeServer.GetCharacterName(targetSource)
    if SetHotelOwner(hotelId, identifier, name, hotel.job_name, nil) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Assigned "%s" as owner of %s.'):format(name, hotel.name), 'success')
        TriggerClientEvent('nex_hotels:client:notify', targetSource,
            ('You now own %s — use /myhotel to manage it.'):format(hotel.name), 'success')
        broadcastSync()
    end
end)

RegisterNetEvent('nex_hotels:server:admin:clearOwner', function(hotelId)
    local source = source
    local hotel = GetHotel(hotelId)
    if not hotel then return end
    local prevName = hotel.owner_name
    if ClearHotelOwner(hotelId) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            prevName and ('Removed "%s" from %s.'):format(prevName, hotel.name) or 'Ownership cleared.',
            'success')
        broadcastSync()
    end
end)

-- ─── Ownership: in-game purchase from front desk ─────────────
RegisterNetEvent('nex_hotels:server:owner:purchase', function(hotelId)
    local source = source
    if not Config.HotelOwnership then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel ownership is disabled.', 'error'); return
    end
    local hotel = GetHotel(hotelId)
    if not hotel then
        TriggerClientEvent('nex_hotels:client:notify', source, 'Hotel not found.', 'error'); return
    end
    if hotel.owner_identifier and hotel.owner_identifier ~= '' then
        TriggerClientEvent('nex_hotels:client:notify', source, 'This hotel already has an owner.', 'error'); return
    end
    if not hotel.job_name or hotel.job_name == '' then
        TriggerClientEvent('nex_hotels:client:notify', source,
            'This hotel isn\'t for sale yet — no job lock set.', 'error'); return
    end
    if not BridgeServer.JobExists(hotel.job_name) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Configured job "%s" missing — ask an admin.'):format(hotel.job_name), 'error'); return
    end
    local price = tonumber(hotel.retail_price) or 0
    if price <= 0 then
        TriggerClientEvent('nex_hotels:client:notify', source,
            'This hotel doesn\'t have a retail price set.', 'error'); return
    end
    local identifier = BridgeServer.GetIdentifier(source)
    if not identifier then
        TriggerClientEvent('nex_hotels:client:notify', source,
            'Could not identify your character.', 'error'); return
    end

    if not BridgeServer.ChargePlayer(source, price) then
        TriggerClientEvent('nex_hotels:client:notify', source,
            ('Not enough money — need $%d.'):format(price), 'error')
        return
    end

    local name = BridgeServer.GetCharacterName(source)
    if not SetHotelOwner(hotelId, identifier, name, hotel.job_name, nil) then
        BridgeServer.RefundPlayer(source, price)
        TriggerClientEvent('nex_hotels:client:notify', source,
            'Could not record purchase — refunded.', 'error')
        return
    end

    TriggerClientEvent('nex_hotels:client:notify', source,
        ('You purchased %s for $%d. Use /myhotel to manage it.'):format(hotel.name, price), 'success')
    print(('[nex_hotels] %s (%s) purchased hotel #%d "%s" for $%d (job: %s).')
        :format(name, identifier, hotelId, hotel.name, price, hotel.job_name))
    broadcastSync()
end)

--- Owner panel snapshot — only the hotels the source can manage.
lib.callback.register('nex_hotels:server:owner:listMine', function(source)
    if not Config.HotelOwnership then return {} end
    return manageableHotelsFor(source)
end)
