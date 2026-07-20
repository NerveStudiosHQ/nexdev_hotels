-- ═══════════════════════════════════════════════════════════
-- HOTELS CLIENT
-- World blips, peds, two-step entry (front desk → room door),
-- in-room interactions (storage / clothing / safe / minibar / leave),
-- IPL loading per occupied room
-- ═══════════════════════════════════════════════════════════

local hotels = {}            -- snapshot from server
local occupancy = {}         -- { [hotelId] = { roomId, roomId, ... } } — array of taken room IDs
local doorLocks = {}         -- { [hotelId] = { [roomId] = true|false } } — true=locked, false=unlocked
local blips = {}             -- [hotelId] = blip handle (hotel map blips)
local peds  = {}             -- [hotelId] = ped handle
-- A character can hold several rooms per hotel (Config.RentLimits.PerHotel) and
-- rent at multiple hotels at once. Every per-hotel cache is nested by roomId.
local myRentals = {}         -- [hotelId][roomId] = { roomId, expiresAt }
local myKeys = {}            -- [hotelId][roomId] = { roomId, expiresAt } granted by a renter
local rentalBlips = {}       -- [hotelId][roomId] = blip handle (private GPS marker per rented room)
local doorInteracted = {}    -- [hotelId][roomId] = true once the renter has touched that door
                              --             (suppresses GPS blip + cone marker after that)
local insideRoom = nil       -- { hotelId, roomId } — set when player teleports in
local enteredAt = 0          -- GetGameTimer() when player teleported in
local LEAVE_COOLDOWN_MS = 2000  -- after entering, wait this long before leave prompt arms
local loadedIpls = {}        -- IPL names currently requested (so we can release on exit)
local currentPrompt = nil    -- string currently shown in textUI

-- ─── helpers ─────────────────────────────────────────────────

local function showPrompt(text)
    if currentPrompt == text then return end
    currentPrompt = text
    lib.showTextUI(text)
end

local function hidePrompt()
    if currentPrompt then
        currentPrompt = nil
        lib.hideTextUI()
    end
end

local function findHotel(id)
    for _, h in ipairs(hotels) do if h.id == id then return h end end
end

local function findRoom(hotel, id)
    if not hotel then return nil end
    for _, r in ipairs(hotel.rooms) do if r.id == id then return r end end
end

-- Merged per-room access: [hotelId][roomId] = { roomId, expiresAt }. A room you
-- rent takes precedence over a key to the same room.
local function buildRoomAccess()
    local access = {}
    for hotelId, rooms in pairs(myKeys) do
        access[hotelId] = access[hotelId] or {}
        for roomId, r in pairs(rooms) do access[hotelId][roomId] = r end
    end
    for hotelId, rooms in pairs(myRentals) do
        access[hotelId] = access[hotelId] or {}
        for roomId, r in pairs(rooms) do access[hotelId][roomId] = r end
    end
    return access
end

--- Returns the visual CENTER of a door entity using its bounding box.
--- Always lands mid-height on the door, regardless of where the model's
--- origin is (some doors anchor at the bottom-hinge, others at the center).
local function getDoorEntityCenter(hash, x, y, z, searchRadius)
    if type(hash) == 'string' then hash = joaat(hash) end
    local entity = GetClosestObjectOfType(
        x + 0.0, y + 0.0, z + 0.0,
        searchRadius or 2.0, hash, false, false, false
    )
    if entity ~= 0 then
        local minD, maxD = GetModelDimensions(hash)
        if minD and maxD then
            local cx = (minD.x + maxD.x) * 0.5
            local cy = (minD.y + maxD.y) * 0.5
            local cz = (minD.z + maxD.z) * 0.5
            return GetOffsetFromEntityInWorldCoords(entity, cx, cy, cz)
        end
        return GetEntityCoords(entity)
    end
    -- Fallback when entity isn't streamed yet — best-guess at handle height
    return vector3(x, y, z + 1.0)
end

--- Returns `{coords}` for the renter's floating [E] indicator on a room.
--- Single positioned door → its visual center (bounding-box midpoint).
--- Double doors → midpoint between the two door centers.
--- Falls back to room.entry (chest height) when no positioned doors exist
--- AND no string-name door is set.
function NexHotels_DoorIndicator(room)
    if not room then return nil end

    local raw = room.door_object

    -- Positioned doors: use each door's bounding-box center, then average
    if type(raw) == 'table' then
        local list
        if raw.x and raw.y and raw.z and (raw.hash or raw.model) then
            list = { raw }
        else
            list = raw
        end
        local centers = {}
        for _, d in ipairs(list) do
            if type(d) == 'table' and d.x and d.y and d.z then
                local hash = d.hash or d.model
                local c = getDoorEntityCenter(hash, d.x, d.y, d.z, 2.0)
                if c then centers[#centers + 1] = c end
            end
        end
        if #centers > 0 then
            local sx, sy, sz = 0.0, 0.0, 0.0
            for _, c in ipairs(centers) do
                sx = sx + c.x; sy = sy + c.y; sz = sz + c.z
            end
            local n = #centers
            return { x = sx / n, y = sy / n, z = sz / n }
        end
    end

    -- Legacy string/number model: search for entity near room.entry, take its center
    if (type(raw) == 'string' or type(raw) == 'number') and room.entry then
        local c = getDoorEntityCenter(raw, room.entry.x, room.entry.y, room.entry.z, 4.0)
        if c then return { x = c.x, y = c.y, z = c.z } end
    end

    -- No door configured at all → chest-height marker at room.entry
    if room.entry then
        return { x = room.entry.x, y = room.entry.y, z = room.entry.z + 1.05 }
    end
    return nil
end

local function getDoorIndicator(room) return NexHotels_DoorIndicator(room) end

--- Server-pushed lock state for a specific room. Defaults to locked.
local function isMyDoorLocked(hotelId, roomId)
    local m = doorLocks[hotelId]
    if m == nil then return true end
    local s = m[roomId]
    if s == nil then return true end
    return s
end

-- Clear one room's blip, or (roomId == nil) every blip at the hotel.
local function clearRentalBlipFor(hotelId, roomId)
    local hotelBlips = rentalBlips[hotelId]
    if not hotelBlips then return end
    local function drop(b)
        if b and DoesBlipExist(b) then SetBlipRoute(b, false); RemoveBlip(b) end
    end
    if roomId ~= nil then
        drop(hotelBlips[roomId])
        hotelBlips[roomId] = nil
        if next(hotelBlips) == nil then rentalBlips[hotelId] = nil end
    else
        for _, b in pairs(hotelBlips) do drop(b) end
        rentalBlips[hotelId] = nil
    end
end

local function clearAllRentalBlips()
    for hotelId in pairs(rentalBlips) do clearRentalBlipFor(hotelId) end
end

local function showRentalBlip(hotelId, roomId)
    clearRentalBlipFor(hotelId, roomId)
    local rooms = myRentals[hotelId]; if not rooms then return end
    if not rooms[roomId] then return end
    local hotel; for _, h in ipairs(hotels) do if h.id == hotelId then hotel = h; break end end
    if not hotel then return end
    local room; for _, x in ipairs(hotel.rooms) do if x.id == roomId then room = x; break end end
    if not room or not room.entry then return end

    local b = AddBlipForCoord(room.entry.x, room.entry.y, room.entry.z)
    SetBlipSprite(b, 40)
    SetBlipColour(b, 0)
    SetBlipScale(b, 0.85)
    SetBlipAsShortRange(b, false)
    SetBlipRoute(b, true)
    SetBlipRouteColour(b, 0)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(('Your Room — %s'):format(room.label or ''))
    EndTextCommandSetBlipName(b)
    rentalBlips[hotelId] = rentalBlips[hotelId] or {}
    rentalBlips[hotelId][roomId] = b
end

local function refreshAllRentalBlips()
    for hotelId, rooms in pairs(myRentals) do
        for roomId in pairs(rooms) do showRentalBlip(hotelId, roomId) end
    end
end

--- Safely teleport a player so they don't fall through MLO floors / under the map.
--- Requests collision + interior at the destination, waits for them to actually
--- load before lifting the screen fade.
local function teleport(coords)
    local x, y, z = coords.x + 0.0, coords.y + 0.0, coords.z + 0.0
    local h = coords.heading or 0.0
    local ped = PlayerPedId()

    -- 1. Fade out and freeze movement so the player doesn't drift mid-load.
    DoScreenFadeOut(Config.FadeDuration)
    SetPlayerControl(PlayerId(), false, 0)
    FreezeEntityPosition(ped, true)
    local fadeDeadline = GetGameTimer() + Config.FadeDuration + 200
    while not IsScreenFadedOut() and GetGameTimer() < fadeDeadline do Wait(0) end

    -- 2. Pre-load collision and the interior at the destination.
    RequestCollisionAtCoord(x, y, z)
    NewLoadSceneStart(x, y, z, 0.0, 0.0, 0.0, 50.0, 0)
    local interior = GetInteriorAtCoords(x, y, z)
    if interior and interior ~= 0 then LoadInterior(interior) end

    -- 3. Move the ped.
    SetEntityCoords(ped, x, y, z, false, false, false, false)
    SetEntityHeading(ped, h)

    -- 4. Wait until the world is actually loaded around them. Bail after 5s
    --    so we never strand the player on a black screen.
    local loadDeadline = GetGameTimer() + 5000
    while GetGameTimer() < loadDeadline do
        local interiorReady = (interior == 0) or IsInteriorReady(interior)
        local collisionReady = HasCollisionLoadedAroundEntity(ped)
        if interiorReady and collisionReady then break end
        RequestCollisionAtCoord(x, y, z)
        if interior and interior ~= 0 then LoadInterior(interior) end
        Wait(50)
    end
    if IsNewLoadSceneActive() then NewLoadSceneStop() end

    -- 5. Restore control + fade back in.
    FreezeEntityPosition(ped, false)
    SetPlayerControl(PlayerId(), true, 0)
    Wait(150)
    DoScreenFadeIn(Config.FadeDuration)
end

-- ─── blips ───────────────────────────────────────────────────

local function clearBlips()
    for _, b in pairs(blips) do if DoesBlipExist(b) then RemoveBlip(b) end end
    blips = {}
end

local function rebuildBlips()
    clearBlips()
    for _, hotel in ipairs(hotels) do
        if hotel.blip then
            local b = AddBlipForCoord(hotel.entrance.x, hotel.entrance.y, hotel.entrance.z)
            SetBlipSprite(b, hotel.blip.sprite or 475)
            SetBlipColour(b, hotel.blip.color or 13)
            SetBlipScale(b, hotel.blip.scale or 0.9)
            SetBlipAsShortRange(b, true)
            BeginTextCommandSetBlipName('STRING')
            AddTextComponentSubstringPlayerName(hotel.blip.label or hotel.name)
            EndTextCommandSetBlipName(b)
            blips[hotel.id] = b
        end
    end
end

-- ─── peds (watchdog-style) ──────────────────────────────────
-- One-shot spawning on sync was unreliable: when sync arrives during the
-- player's loading screen (typical on a server-cold start), RequestModel
-- never resolves and the ped is silently lost forever. The watchdog below
-- keeps trying until each ped exists, then leaves it alone.

local function clearPeds()
    for _, p in pairs(peds) do if DoesEntityExist(p) then DeleteEntity(p) end end
    peds = {}
end

-- Drop peds for hotels that were deleted / changed. Called from sync.
local function reconcilePeds()
    for hotelId, p in pairs(peds) do
        local want
        for _, h in ipairs(hotels) do
            if h.id == hotelId and h.ped and h.ped.hash then want = h; break end
        end
        if not want then
            if DoesEntityExist(p) then DeleteEntity(p) end
            peds[hotelId] = nil
        end
    end
end

local function tryPedFor(hotel)
    if peds[hotel.id] and DoesEntityExist(peds[hotel.id]) then return true end
    if not (hotel.ped and hotel.ped.hash and hotel.ped.x) then return true end

    local model = hotel.ped.hash
    if type(model) == 'string' then model = joaat(model) end
    if not IsModelInCdimage(model) then
        if Config.Debug then
            print(('[nexdev_hotels] Invalid ped model 0x%X for "%s"'):format(model, hotel.name))
        end
        return true  -- can't ever load this one; stop retrying
    end

    RequestModel(model)
    local deadline = GetGameTimer() + 8000
    while not HasModelLoaded(model) and GetGameTimer() < deadline do Wait(100) end
    if not HasModelLoaded(model) then return false end  -- retry next tick

    local p = CreatePed(4, model, hotel.ped.x + 0.0, hotel.ped.y + 0.0, hotel.ped.z - 1.0,
                        hotel.ped.heading or 0.0, false, true)
    if not p or p == 0 then SetModelAsNoLongerNeeded(model); return false end

    FreezeEntityPosition(p, true)
    SetEntityInvincible(p, true)
    SetBlockingOfNonTemporaryEvents(p, true)
    SetModelAsNoLongerNeeded(model)
    peds[hotel.id] = p
    return true
end

CreateThread(function()
    while true do
        local allDone = true
        for _, hotel in ipairs(hotels) do
            if not tryPedFor(hotel) then allDone = false end
        end
        -- Slow down once everything is settled, but stay alive so freshly
        -- imported / restored hotels still get a ped on the next loop.
        Wait(allDone and 4000 or 1500)
    end
end)

-- ─── IPL loading ─────────────────────────────────────────────
-- IPL templates can include placeholders that get expanded per-room:
--   *f = floor number, *r = zero-padded room number (01-99)

local function expandIpl(template, floor, room)
    return (template
        :gsub('%*f', tostring(floor))
        :gsub('%*r', ('%02d'):format(room)))
end

local function loadRoomIpls(hotel, room)
    if hotel.interior_type ~= 'ipl' or not hotel.interior_loading then return end
    local defaults = hotel.interior_loading.Default or hotel.interior_loading.default
    if type(defaults) ~= 'table' then return end
    for _, template in ipairs(defaults) do
        local name = expandIpl(template, room.floor_number, room.room_number)
        RequestIpl(name)
        loadedIpls[#loadedIpls + 1] = name
    end
end

local function unloadRoomIpls()
    for _, name in ipairs(loadedIpls) do RemoveIpl(name) end
    loadedIpls = {}
end

-- ─── server ↔ client sync ───────────────────────────────────

RegisterNetEvent('nexdev_hotels:client:sync', function(data)
    hotels = data or {}
    _G.__nexdev_hotels_snapshot = hotels
    rebuildBlips()
    reconcilePeds()
    refreshAllRentalBlips()
    if rentOpen and rentHotelId then
        local h; for _, x in ipairs(hotels) do if x.id == rentHotelId then h = x; break end end
        if h then
            SendNUIMessage({
                action = 'syncRent',
                data = { hotel = h, occupancy = occupancy[rentHotelId] or {} },
            })
        else
            closeRentMenu()
        end
    end
end)

RegisterNetEvent('nexdev_hotels:client:notify', function(msg, type)
    lib.notify({ description = msg, type = type or 'inform', duration = 4000 })
end)

RegisterNetEvent('nexdev_hotels:client:setRental', function(hotelId, roomId, expiresAt)
    myRentals[hotelId] = myRentals[hotelId] or {}
    myRentals[hotelId][roomId] = { roomId = roomId, expiresAt = expiresAt }
    doorInteracted[hotelId] = doorInteracted[hotelId] or {}
    doorInteracted[hotelId][roomId] = nil  -- new rental → re-show wayfinding indicators
    showRentalBlip(hotelId, roomId)
    -- If the rent screen is open AT THIS hotel, push the room so its banner /
    -- countdown updates live (covers both a fresh rent and an extension).
    if rentOpen and rentHotelId == hotelId then
        SendNUIMessage({
            action = 'syncRentRoom',
            data = { rental = { hotelId = hotelId, roomId = roomId, expiresAt = expiresAt } },
        })
    end
end)

RegisterNetEvent('nexdev_hotels:client:setKey', function(hotelId, roomId, expiresAt)
    myKeys[hotelId] = myKeys[hotelId] or {}
    myKeys[hotelId][roomId] = { roomId = roomId, expiresAt = expiresAt }
end)

RegisterNetEvent('nexdev_hotels:client:clearKey', function(hotelId, roomId, exitCoords)
    if myKeys[hotelId] then
        myKeys[hotelId][roomId] = nil
        if next(myKeys[hotelId]) == nil then myKeys[hotelId] = nil end
    end
    -- Only kick the player out if they were inside THIS exact room on a key
    -- (not one they also rent themselves).
    local owns = myRentals[hotelId] and myRentals[hotelId][roomId]
    if insideRoom and insideRoom.hotelId == hotelId and insideRoom.roomId == roomId and not owns then
        insideRoom = nil
        enteredAt = 0
        TriggerEvent('nexdev_hotels:client:exitRoomZones')
        if exitCoords then teleport(exitCoords) end
        unloadRoomIpls()
    end
end)

RegisterNetEvent('nexdev_hotels:client:clearAllKeys', function()
    myKeys = {}
end)

RegisterNetEvent('nexdev_hotels:client:occupancy', function(data)
    occupancy = data or {}
    if rentOpen and rentHotelId then
        SendNUIMessage({
            action = 'syncRentOccupancy',
            data = { occupancy = occupancy[rentHotelId] or {} },
        })
    end
end)

RegisterNetEvent('nexdev_hotels:client:doorLocks', function(data)
    doorLocks = data or {}
    _G.__nexdev_hotels_doorLocks = doorLocks
    -- Force the door system thread to reapply states immediately
    TriggerEvent('nexdev_hotels:client:doorLocksChanged')
end)

RegisterNetEvent('nexdev_hotels:client:clearRental', function(hotelId, roomId, exitCoords)
    -- roomId given → drop that one room; roomId nil → drop every room at the hotel
    -- (used when a whole hotel is deleted).
    if roomId ~= nil then
        if myRentals[hotelId] then
            myRentals[hotelId][roomId] = nil
            if next(myRentals[hotelId]) == nil then myRentals[hotelId] = nil end
        end
        if myKeys[hotelId] then
            myKeys[hotelId][roomId] = nil
            if next(myKeys[hotelId]) == nil then myKeys[hotelId] = nil end
        end
        if doorInteracted[hotelId] then doorInteracted[hotelId][roomId] = nil end
        clearRentalBlipFor(hotelId, roomId)
    else
        myRentals[hotelId] = nil
        myKeys[hotelId] = nil
        doorInteracted[hotelId] = nil
        clearRentalBlipFor(hotelId)
    end

    -- If the player was inside an affected room, also clear interior state.
    if insideRoom and insideRoom.hotelId == hotelId and (roomId == nil or insideRoom.roomId == roomId) then
        insideRoom = nil
        enteredAt = 0
        TriggerEvent('nexdev_hotels:client:exitRoomZones')
        if exitCoords then teleport(exitCoords) end
        unloadRoomIpls()
    end

    -- Keep an open rent screen in sync (e.g. checking out one room of several).
    if rentOpen and rentHotelId == hotelId then
        SendNUIMessage({ action = 'syncRentRoomClear', data = { hotelId = hotelId, roomId = roomId } })
    end
end)

-- Sweep all rentals (character switch / detach).
RegisterNetEvent('nexdev_hotels:client:clearAllRentals', function()
    myRentals = {}
    myKeys = {}
    doorInteracted = {}
    insideRoom = nil
    enteredAt = 0
    clearAllRentalBlips()
    TriggerEvent('nexdev_hotels:client:exitRoomZones')
    unloadRoomIpls()
end)

-- "Leave Room" — go from the interior to the hallway right outside the door.
-- Rental is kept, blip stays, IPLs stay loaded (the hallway is in the same IPL set).
RegisterNetEvent('nexdev_hotels:client:exitToHallway', function(hotelId, coords)
    if insideRoom and insideRoom.hotelId == hotelId then
        insideRoom = nil
        enteredAt = 0
        TriggerEvent('nexdev_hotels:client:exitRoomZones')
    end
    if coords then teleport(coords) end
end)

AddEventHandler('onResourceStart', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    TriggerServerEvent('nexdev_hotels:server:requestSync')
end)

AddEventHandler('playerSpawned', function()
    TriggerServerEvent('nexdev_hotels:server:requestSync')
end)

-- Aggressive resync watchdog. On a freshly booted server, the first sync request
-- can race against the server's boot thread (queued + drained later) — but if
-- network drops it or the broadcast is missed, we'd have no data. This loop
-- re-asks every 3s until we actually receive a non-empty snapshot, capped so
-- we don't spam forever on truly empty servers.
CreateThread(function()
    Wait(2000)  -- give the initial onResourceStart-fired requestSync a chance first
    local attempts = 0
    while #hotels == 0 and attempts < 20 do
        attempts = attempts + 1
        print(('[nexdev_hotels] No hotel data yet — re-requesting sync (attempt %d)…'):format(attempts))
        TriggerServerEvent('nexdev_hotels:server:requestSync')
        Wait(3000)
    end
    if #hotels > 0 then
        print(('[nexdev_hotels] Sync settled: %d hotel(s) loaded.'):format(#hotels))
    end
end)

AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    clearBlips(); clearPeds(); clearAllRentalBlips(); unloadRoomIpls()
end)

-- ─── front desk: rent menu (NUI-based) ─────────────────────

local rentOpen = false
local rentHotelId = nil

local function openRentMenu(hotel)
    rentOpen = true
    rentHotelId = hotel.id

    -- Pass every room the player holds at THIS hotel (a player may rent several
    -- here, and also have rentals at other hotels).
    local rentalsForUI = {}
    local mine = myRentals[hotel.id]
    if mine then
        for roomId, r in pairs(mine) do
            rentalsForUI[#rentalsForUI + 1] = { hotelId = hotel.id, roomId = roomId, expiresAt = r.expiresAt }
        end
    end

    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'setLocale', data = LocaleUI() })
    SendNUIMessage({
        action = 'openRent',
        data = {
            hotel = hotel,
            occupancy = occupancy[hotel.id] or {},
            rentals = rentalsForUI,
            accent = (Config.Theme and Config.Theme.AccentColor) or '#FFFFFF',
        },
    })
end

local function closeRentMenu()
    if not rentOpen then return end
    rentOpen = false
    rentHotelId = nil
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'closeRent' })
end

RegisterNUICallback('rentClose', function(_, cb)
    closeRentMenu(); cb({ ok = true })
end)

RegisterNUICallback('rentRoom', function(data, cb)
    -- Rent another room. Leave the screen open so the player can rent more
    -- (up to Config.RentLimits) or manage what they have.
    if data and data.hotelId and data.roomId then
        TriggerServerEvent('nexdev_hotels:server:rent', data.hotelId, data.roomId, data.days or 1)
    end
    cb({ ok = true })
end)

RegisterNUICallback('rentExtend', function(data, cb)
    -- Pay for `days` more days on a specific room at the open hotel.
    if data and data.roomId and data.days and rentHotelId then
        TriggerServerEvent('nexdev_hotels:server:extend', rentHotelId, data.roomId, data.days)
    end
    cb({ ok = true })
end)

RegisterNUICallback('rentCheckout', function(data, cb)
    -- Check out of ONE room at the open hotel; other rooms are kept.
    if rentHotelId and data and data.roomId then
        TriggerServerEvent('nexdev_hotels:server:checkout', rentHotelId, data.roomId)
    end
    cb({ ok = true })
end)

RegisterNUICallback('rentManageKeys', function(data, cb)
    local roomId = data and tonumber(data.roomId)
    if not rentHotelId or not roomId or not (myRentals[rentHotelId] and myRentals[rentHotelId][roomId]) then
        cb({ ok = false, message = L('notify.only_renter_manage_keys') })
        return
    end
    local keys = lib.callback.await('nexdev_hotels:server:listKeys', false, rentHotelId, roomId)
    cb({ ok = keys ~= false, keys = keys or {}, message = keys == false and 'Could not load room keys.' or nil })
end)

RegisterNUICallback('rentGiveKey', function(data, cb)
    local roomId = data and tonumber(data.roomId)
    if not rentHotelId or not roomId then
        cb({ ok = false, message = L('notify.no_room_selected') })
        return
    end
    local playerId = data and tonumber(data.playerId)
    local result = lib.callback.await('nexdev_hotels:server:giveKeyById', false, rentHotelId, roomId, playerId)
    cb(result or { ok = false, message = L('notify.give_key_failed') })
end)

RegisterNUICallback('rentRemoveKey', function(data, cb)
    local roomId = data and tonumber(data.roomId)
    if not rentHotelId or not roomId then
        cb({ ok = false, message = L('notify.no_room_selected') })
        return
    end
    local result = lib.callback.await('nexdev_hotels:server:removeKeyByIdentifier', false, rentHotelId, roomId, data and data.identifier)
    cb(result or { ok = false, message = L('notify.remove_key_failed') })
end)

RegisterNUICallback('rentBuyHotel', function(_, cb)
    -- Player clicked the "Buy Hotel" CTA on the rent screen. Server validates
    -- ownership state, retail_price, job lock, and funds.
    if rentHotelId then
        TriggerServerEvent('nexdev_hotels:server:owner:purchase', rentHotelId)
    end
    cb({ ok = true })
end)

RegisterNUICallback('rentRecovery', function(_, cb)
    -- Open the player's recovery locker (items recovered from past rentals).
    local sid = lib.callback.await('nexdev_hotels:server:openRecovery', false)
    if sid and GetResourceState('ox_inventory') == 'started' then
        closeRentMenu()
        Wait(50)
        exports.ox_inventory:openInventory('stash', sid)
    else
        lib.notify({ description = L('notify.recovery_unavailable'), type = 'error' })
    end
    cb({ ok = true })
end)

RegisterCommand('hotelkeys', function()
    if not rentOpen then
        lib.notify({ description = L('notify.open_front_desk_keys'), type = 'error' })
    end
end, false)

-- ─── elevator: floor menu ───────────────────────────────────

local function openFloorMenu(hotel, elevator, currentStopId)
    local options = {}
    for _, stop in ipairs(elevator.stops or {}) do
        if stop.id ~= currentStopId then
            options[#options + 1] = {
                title = stop.label,
                description = ('%.1f, %.1f, %.1f'):format(stop.coords.x, stop.coords.y, stop.coords.z),
                icon = 'arrow-up-down',
                onSelect = function() teleport(stop.coords) end,
            }
        end
    end
    if #options == 0 then
        options[#options + 1] = { title = L('prompt.no_other_floors'), disabled = true }
    end
    lib.registerContext({
        id = 'nexdev_hotels_elevator',
        title = ('%s — %s'):format(hotel.name, elevator.name),
        options = options,
    })
    lib.showContext('nexdev_hotels_elevator')
end

-- ─── interior interactions menu (storage/clothing/safe/minibar) ─

local function openMinibar(hotel, room)
    local shopId = lib.callback.await('nexdev_hotels:server:openMinibar', false, hotel.id, room.id)
    if not shopId then
        lib.notify({ description = L('notify.cant_use'), type = 'error' })
        return
    end
    if GetResourceState('ox_inventory') == 'started' then
        exports.ox_inventory:openInventory('shop', { type = shopId, id = 1 })
    else
        lib.notify({ description = L('notify.no_inventory'), type = 'error' })
    end
end

local function openClothing(hotel, room)
    -- illenium-appearance: open the wardrobe / outfits menu
    if GetResourceState('illenium-appearance') == 'started' then
        TriggerEvent('illenium-appearance:client:openOutfitMenu')
    else
        lib.notify({ description = L('notify.no_clothing'), type = 'error' })
    end
end

local function openStash(hotel, room, kind)
    local stash = lib.callback.await('nexdev_hotels:server:openStash', false, hotel.id, room.id, kind)
    if not stash then
        lib.notify({ description = L('notify.cant_open'), type = 'error' })
        return
    end
    if GetResourceState('ox_inventory') == 'started' then
        exports.ox_inventory:openInventory('stash', stash)
    else
        lib.notify({ description = L('notify.no_inventory'), type = 'error' })
    end
end

-- ─── interaction loop ───────────────────────────────────────

local function distSq(a, bx, by, bz)
    local dx, dy, dz = a.x - bx, a.y - by, a.z - bz
    return dx*dx + dy*dy + dz*dz
end

CreateThread(function()
    local INT_DIST_SQ = Config.InteractDistance * Config.InteractDistance

    while true do
        local sleep = 500

        -- Per-tick check (was one-shot before): if target mode is configured AND
        -- ox_target is actually running, we cede control. If ox_target dies later,
        -- this loop seamlessly takes over again next tick.
        local targetActive = Config.Interact == 'target' and GetResourceState('ox_target') == 'started'

        if targetActive then
            hidePrompt()
            sleep = 2000
        else
        local ped = PlayerPedId()
        local pcoords = GetEntityCoords(ped)
        local handled = false

        do
            -- Renter-only in-room interactions (storage / safe / clothing / minibar).
            -- Always active for any room you currently rent, gated by proximity.
            -- Doors are handled separately by the keycap [E] indicator.
            for hotelId, rooms in pairs(buildRoomAccess()) do
                local hotel = findHotel(hotelId)
                for roomId in pairs(rooms) do
                    local room = findRoom(hotel, roomId)
                    if hotel and room then
                        local promptText, action
                        if room.storage and distSq(room.storage, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                            promptText, action = L('prompt.open_storage'), function() openStash(hotel, room, 'storage') end
                        elseif room.safe and distSq(room.safe, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                            promptText, action = L('prompt.open_safe'), function() openStash(hotel, room, 'safe') end
                        elseif room.clothing and distSq(room.clothing, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                            promptText, action = L('prompt.change_clothes'), function() openClothing(hotel, room) end
                        elseif room.minibar and distSq(room.minibar, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                            promptText, action = L('prompt.minibar'), function() openMinibar(hotel, room) end
                        end

                        if promptText then
                            sleep = 0; handled = true
                            showPrompt(promptText)
                            if IsControlJustReleased(0, Config.InteractKey) then
                                hidePrompt(); action()
                            end
                            break
                        end
                    end
                end
                if handled then break end
            end
        end

        if not handled then
            -- Front desks (any hotel)
            for _, hotel in ipairs(hotels) do
                if distSq(hotel.entrance, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    sleep = 0; handled = true
                    showPrompt(L('prompt.front_desk', hotel.name))
                    if IsControlJustReleased(0, Config.InteractKey) then
                        hidePrompt(); openRentMenu(hotel)
                    end
                    break
                end
            end

            -- Elevator stops (works for everyone, anywhere in any hotel)
            if not handled then
                for _, hotel in ipairs(hotels) do
                    if hotel.elevators then
                        for _, elev in ipairs(hotel.elevators) do
                            for _, stop in ipairs(elev.stops or {}) do
                                if distSq(stop.coords, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                                    sleep = 0; handled = true
                                    showPrompt(L('prompt.elevator', elev.name, stop.label))
                                    if IsControlJustReleased(0, Config.InteractKey) then
                                        hidePrompt(); openFloorMenu(hotel, elev, stop.id)
                                    end
                                    break
                                end
                            end
                            if handled then break end
                        end
                    end
                    if handled then break end
                end
            end

            -- (Renter doors are entirely handled by the dedicated floating
            --  [E] indicator thread — no textUI prompt here.)
        end

        if not handled then hidePrompt() end
        end  -- close `else` of targetActive

        Wait(sleep)
    end
end)

-- ─── door lock indicator (renter only — ox_doorlock style) ─────
-- A small floating "[E]" text at the renter's door indicator coord (single
-- door position or midpoint of double doors). No marker, no textUI prompt,
-- no target option — just the [E] hint and a direct key listener. Pressing
-- E while in range toggles the door lock for that hotel.

CreateThread(function()
    local INTERACT_RANGE_SQ = 1.8 * 1.8
    local SHOW_RANGE_SQ     = 10.0 * 10.0
    local nuiVisible        = false  -- so we only send "hide" once when leaving range

    while true do
        local sleep = 250
        local payload  -- non-nil = push to NUI this frame

        local access = buildRoomAccess()
        if next(access) then
            local pcoords = GetEntityCoords(PlayerPedId())
            local pressed = IsControlJustReleased(0, 38)
            local closestD2, closestHotelId, closestRoomId, closestInd, closestLocked

            for hotelId, rooms in pairs(access) do
                local hotel = findHotel(hotelId)
                for roomId in pairs(rooms) do
                    local room = findRoom(hotel, roomId)
                    if hotel and room then
                        local ind = getDoorIndicator(room)
                        if ind then
                            local dx, dy, dz = pcoords.x - ind.x, pcoords.y - ind.y, pcoords.z - ind.z
                            local d2 = dx*dx + dy*dy + dz*dz
                            if d2 < SHOW_RANGE_SQ and (not closestD2 or d2 < closestD2) then
                                closestD2      = d2
                                closestHotelId = hotelId
                                closestRoomId  = roomId
                                closestInd     = ind
                                closestLocked  = isMyDoorLocked(hotelId, roomId)
                            end
                        end
                    end
                end
            end

            if closestInd then
                sleep = 0  -- update screen position every frame for smooth tracking
                local onScreen, sx, sy = World3dToScreen2d(closestInd.x, closestInd.y, closestInd.z)
                if onScreen then
                    local distC = math.sqrt(closestD2)
                    local scale = math.max(0.55, math.min(1.30, 2.0 / (distC + 1.2)))
                    payload = {
                        show   = true,
                        x      = sx,
                        y      = sy,
                        locked = closestLocked,
                        scale  = scale,
                    }
                end

                if pressed and closestD2 < INTERACT_RANGE_SQ then
                    TriggerServerEvent('nexdev_hotels:server:toggleDoorLock', closestHotelId, closestRoomId)
                    -- Player has found their door — drop the wayfinding indicators for
                    -- THIS room: the GPS blip + route AND the floating cone above the door.
                    doorInteracted[closestHotelId] = doorInteracted[closestHotelId] or {}
                    doorInteracted[closestHotelId][closestRoomId] = true
                    clearRentalBlipFor(closestHotelId, closestRoomId)
                end
            end
        end

        if payload then
            SendNUIMessage({ action = 'doorPrompt', data = payload })
            nuiVisible = true
        elseif nuiVisible then
            SendNUIMessage({ action = 'doorPrompt', data = { show = false } })
            nuiVisible = false
        end

        Wait(sleep)
    end
end)

-- ─── private "your room" indicator (renter only) ────────────
-- Floats an upside-down cone over the rented room's door whenever the
-- player is outside their room AND within 50m of the door. Pulses gently.

CreateThread(function()
    while true do
        local sleep = 1000

        if next(myRentals) and not insideRoom then
            local pcoords = GetEntityCoords(PlayerPedId())
            for hotelId, rooms in pairs(myRentals) do
                local hotel = findHotel(hotelId)
                for roomId in pairs(rooms) do
                    -- Once the renter has touched a given door, its cone is no
                    -- longer needed — they've found that room.
                    local interacted = doorInteracted[hotelId] and doorInteracted[hotelId][roomId]
                    if not interacted then
                        local room = findRoom(hotel, roomId)
                        if room and room.entry then
                            local dx = pcoords.x - room.entry.x
                            local dy = pcoords.y - room.entry.y
                            local dz = pcoords.z - room.entry.z
                            if (dx*dx + dy*dy + dz*dz) < (50.0 * 50.0) then
                                sleep = 0
                                local t = GetGameTimer() * 0.003
                                local pulse = 0.85 + math.sin(t) * 0.15
                                local zOff = 1.4 + math.sin(t) * 0.10
                                DrawMarker(
                                    0,
                                    room.entry.x, room.entry.y, room.entry.z + zOff,
                                    0, 0, 0, 180.0, 0, 0,
                                    0.55 * pulse, 0.55 * pulse, 0.55 * pulse,
                                    255, 255, 255, 200,
                                    true, true, 2, false, nil, nil, false
                                )
                            end
                        end
                    end
                end
            end
        end

        Wait(sleep)
    end
end)

-- ─── Lock toggle (renter only — server validates) ──────────
-- Toggles the lock on the rented room the player is closest to (or currently inside).
RegisterCommand('togglehotellock', function()
    local access = buildRoomAccess()
    if not next(access) then
        lib.notify({ description = L('notify.no_rented_room'), type = 'error' })
        return
    end

    -- If player is inside one of their rooms, toggle that. Otherwise pick the
    -- nearest rented room's outside door.
    local targetHotelId, targetRoomId
    if insideRoom and access[insideRoom.hotelId] and access[insideRoom.hotelId][insideRoom.roomId] then
        targetHotelId, targetRoomId = insideRoom.hotelId, insideRoom.roomId
    else
        local pcoords = GetEntityCoords(PlayerPedId())
        local bestDist
        for hotelId, rooms in pairs(access) do
            local hotel = findHotel(hotelId)
            for roomId in pairs(rooms) do
                local room = findRoom(hotel, roomId)
                if room and room.entry then
                    local dx = pcoords.x - room.entry.x
                    local dy = pcoords.y - room.entry.y
                    local dz = pcoords.z - room.entry.z
                    local d2 = dx*dx + dy*dy + dz*dz
                    if not bestDist or d2 < bestDist then
                        bestDist, targetHotelId, targetRoomId = d2, hotelId, roomId
                    end
                end
            end
        end
    end

    if not targetHotelId then
        lib.notify({ description = L('notify.get_closer_door'), type = 'error' })
        return
    end
    TriggerServerEvent('nexdev_hotels:server:toggleDoorLock', targetHotelId, targetRoomId)
end, false)
RegisterKeyMapping('togglehotellock', 'Toggle hotel room door lock', 'keyboard', '')

-- ─── internal action API (used by cl_target.lua) ────────────
-- File-local functions can't be reached from another file, so re-expose them
-- through internal client events. cl_target dispatches; cl_main handles.

AddEventHandler('nexdev_hotels:internal:openRent', function(hotelId)
    local h = findHotel(hotelId); if h then openRentMenu(h) end
end)

AddEventHandler('nexdev_hotels:internal:leaveRoom', function()
    if not insideRoom then return end
    if (GetGameTimer() - enteredAt) <= LEAVE_COOLDOWN_MS then return end
    TriggerServerEvent('nexdev_hotels:server:leaveRoom', insideRoom.hotelId, insideRoom.roomId)
end)

AddEventHandler('nexdev_hotels:internal:openStash', function(hotelId, roomId, kind)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then openStash(h, r, kind) end
end)

AddEventHandler('nexdev_hotels:internal:openClothing', function(hotelId, roomId)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then openClothing(h, r) end
end)

AddEventHandler('nexdev_hotels:internal:openMinibar', function(hotelId, roomId)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then openMinibar(h, r) end
end)

AddEventHandler('nexdev_hotels:internal:openElevator', function(hotelId, elevId, currentStopId)
    local h = findHotel(hotelId); if not h or not h.elevators then return end
    local e; for _, x in ipairs(h.elevators) do if x.id == elevId then e = x; break end end
    if e then openFloorMenu(h, e, currentStopId) end
end)

-- Public read access for cl_target (it can't see the file-locals).
-- `rentals` is the per-hotel map; `rental` is kept for legacy single-rental code paths.
function NexHotels_GetState()
    return { rentals = myRentals, keys = myKeys, access = buildRoomAccess(), insideRoom = insideRoom, enteredAt = enteredAt }
end

-- ─── debug markers ───────────────────────────────────────────

CreateThread(function()
    while true do
        if Config.Debug then
            for _, hotel in ipairs(hotels) do
                DrawMarker(1, hotel.entrance.x, hotel.entrance.y, hotel.entrance.z - 1.0, 0,0,0, 0,0,0,
                    1.0,1.0,1.0, 0,200,0,120, false,false,2,false,nil,nil,false)
                DrawMarker(1, hotel.exit.x, hotel.exit.y, hotel.exit.z - 1.0, 0,0,0, 0,0,0,
                    1.0,1.0,1.0, 200,0,0,120, false,false,2,false,nil,nil,false)
                for _, room in ipairs(hotel.rooms) do
                    if room.entry then
                        DrawMarker(1, room.entry.x, room.entry.y, room.entry.z - 1.0, 0,0,0, 0,0,0,
                            0.8,0.8,0.8, 0,100,255,120, false,false,2,false,nil,nil,false)
                    end
                end
            end
            Wait(0)
        else
            Wait(1000)
        end
    end
end)
