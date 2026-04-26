-- ═══════════════════════════════════════════════════════════
-- HOTELS CLIENT
-- World blips, peds, two-step entry (front desk → room door),
-- in-room interactions (storage / clothing / safe / minibar / leave),
-- IPL loading per occupied room
-- ═══════════════════════════════════════════════════════════

local hotels = {}            -- snapshot from server
local occupancy = {}         -- { [hotelId] = { [roomId] = true } } — server-broadcast
local blips = {}             -- [hotelId] = blip handle (hotel map blips)
local peds  = {}             -- [hotelId] = ped handle
local rental = nil           -- { hotelId, roomId } — set by server when player rents
local rentalBlip = nil       -- private GPS blip pointing to my rented room's door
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

local function clearRentalBlip()
    if rentalBlip and DoesBlipExist(rentalBlip) then
        SetBlipRoute(rentalBlip, false)
        RemoveBlip(rentalBlip)
    end
    rentalBlip = nil
end

local function showRentalBlip()
    clearRentalBlip()
    if not rental then return end
    local hotel; for _, h in ipairs(hotels) do if h.id == rental.hotelId then hotel = h; break end end
    if not hotel then return end
    local room; for _, r in ipairs(hotel.rooms) do if r.id == rental.roomId then room = r; break end end
    if not room or not room.entry then return end

    local b = AddBlipForCoord(room.entry.x, room.entry.y, room.entry.z)
    SetBlipSprite(b, 40)         -- key
    SetBlipColour(b, 0)          -- white
    SetBlipScale(b, 0.85)
    SetBlipAsShortRange(b, false)
    SetBlipRoute(b, true)        -- enable GPS route
    SetBlipRouteColour(b, 0)
    BeginTextCommandSetBlipName('STRING')
    AddTextComponentSubstringPlayerName(('Your Room — %s'):format(room.label or ''))
    EndTextCommandSetBlipName(b)
    rentalBlip = b
end

local function teleport(coords)
    DoScreenFadeOut(Config.FadeDuration)
    Wait(Config.FadeDuration)
    local ped = PlayerPedId()
    SetEntityCoords(ped, coords.x, coords.y, coords.z, false, false, false, false)
    SetEntityHeading(ped, coords.heading or 0.0)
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
            print(('[nex_hotels] Invalid ped model 0x%X for "%s"'):format(model, hotel.name))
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
-- Replaces *f and *r placeholders the same way RiP-hotels does:
-- *f = floor number, *r = zero-padded room number (01-99)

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

RegisterNetEvent('nex_hotels:client:sync', function(data)
    hotels = data or {}
    _G.__nex_hotels_snapshot = hotels
    rebuildBlips()
    reconcilePeds()
    if rental then showRentalBlip() end  -- re-attach if room data changed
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

RegisterNetEvent('nex_hotels:client:notify', function(msg, type)
    lib.notify({ description = msg, type = type or 'inform', duration = 4000 })
end)

RegisterNetEvent('nex_hotels:client:setRental', function(hotelId, roomId, expiresAt)
    rental = { hotelId = hotelId, roomId = roomId, expiresAt = expiresAt }
    showRentalBlip()
    -- If the rent screen is open, push the new rental info so the countdown updates live
    if rentOpen and rentHotelId then
        SendNUIMessage({ action = 'syncRentRental', data = { rental = rental } })
    end
end)

RegisterNetEvent('nex_hotels:client:occupancy', function(data)
    occupancy = data or {}
    if rentOpen and rentHotelId then
        SendNUIMessage({
            action = 'syncRentOccupancy',
            data = { occupancy = occupancy[rentHotelId] or {} },
        })
    end
end)

RegisterNetEvent('nex_hotels:client:clearRental', function(exitCoords)
    rental = nil
    insideRoom = nil
    enteredAt = 0
    clearRentalBlip()
    TriggerEvent('nex_hotels:client:exitRoomZones')
    -- Teleport out FIRST, then unload IPLs — otherwise the player flickers
    -- through an empty world for a frame.
    if exitCoords then teleport(exitCoords) end
    unloadRoomIpls()
end)

-- "Leave Room" — go from the interior to the hallway right outside the door.
-- Rental is kept, blip stays, IPLs stay loaded (the hallway is in the same IPL set).
RegisterNetEvent('nex_hotels:client:exitToHallway', function(coords)
    insideRoom = nil
    enteredAt = 0
    TriggerEvent('nex_hotels:client:exitRoomZones')
    if coords then teleport(coords) end
end)

AddEventHandler('onResourceStart', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    TriggerServerEvent('nex_hotels:server:requestSync')
end)

AddEventHandler('playerSpawned', function()
    TriggerServerEvent('nex_hotels:server:requestSync')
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
        print(('[nex_hotels] No hotel data yet — re-requesting sync (attempt %d)…'):format(attempts))
        TriggerServerEvent('nex_hotels:server:requestSync')
        Wait(3000)
    end
    if #hotels > 0 then
        print(('[nex_hotels] Sync settled: %d hotel(s) loaded.'):format(#hotels))
    end
end)

AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    clearBlips(); clearPeds(); clearRentalBlip(); unloadRoomIpls()
end)

-- ─── front desk: rent menu (NUI-based) ─────────────────────

local rentOpen = false
local rentHotelId = nil

local function openRentMenu(hotel)
    rentOpen = true
    rentHotelId = hotel.id
    SetNuiFocus(true, true)
    SendNUIMessage({
        action = 'openRent',
        data = {
            hotel = hotel,
            occupancy = occupancy[hotel.id] or {},
            rental = rental,  -- so UI can mark "your current rental" if any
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
    if data and data.hotelId and data.roomId then
        TriggerServerEvent('nex_hotels:server:rent', data.hotelId, data.roomId, data.days or 1)
    end
    closeRentMenu()
    cb({ ok = true })
end)

RegisterNUICallback('rentExtend', function(data, cb)
    -- Pay for `days` more days on top of the current expiry. Stays open so the
    -- player can see the new countdown immediately.
    if data and data.days then
        TriggerServerEvent('nex_hotels:server:extend', data.days)
    end
    cb({ ok = true })
end)

RegisterNUICallback('rentCheckout', function(_, cb)
    -- Player chose "Check Out" from the front-desk UI; ends rental + teleports to lobby exit
    TriggerServerEvent('nex_hotels:server:checkout')
    closeRentMenu()
    cb({ ok = true })
end)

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
        options[#options + 1] = { title = 'No other floors set', disabled = true }
    end
    lib.registerContext({
        id = 'nex_hotels_elevator',
        title = ('%s — %s'):format(hotel.name, elevator.name),
        options = options,
    })
    lib.showContext('nex_hotels_elevator')
end

-- ─── enter / exit room ──────────────────────────────────────

local function enterRoom(hotel, room)
    if not room.interior then
        lib.notify({ description = 'This room has no interior set.', type = 'error' })
        return
    end
    loadRoomIpls(hotel, room)
    Wait(200)  -- give IPLs a tick to come online
    insideRoom = { hotelId = hotel.id, roomId = room.id }
    teleport(room.interior)
    -- Arm the leave prompt only after a short delay, so it doesn't fire instantly
    -- on the same E-press that brought the player in.
    enteredAt = GetGameTimer()
    TriggerEvent('nex_hotels:client:enterRoomZones', hotel.id, room.id)
end

-- ─── interior interactions menu (storage/clothing/safe/minibar) ─

local function openMinibar(hotel, room)
    local shopId = lib.callback.await('nex_hotels:server:openMinibar', false, hotel.id, room.id)
    if not shopId then
        lib.notify({ description = 'You can\'t use this.', type = 'error' })
        return
    end
    if GetResourceState('ox_inventory') == 'started' then
        exports.ox_inventory:openInventory('shop', { type = shopId, id = 1 })
    else
        lib.notify({ description = 'No inventory resource detected.', type = 'error' })
    end
end

local function openClothing(hotel, room)
    -- illenium-appearance: open the wardrobe / outfits menu
    if GetResourceState('illenium-appearance') == 'started' then
        TriggerEvent('illenium-appearance:client:openOutfitMenu')
    else
        lib.notify({ description = 'No clothing resource detected.', type = 'error' })
    end
end

local function openStash(hotel, room, kind)
    local stash = lib.callback.await('nex_hotels:server:openStash', false, hotel.id, room.id, kind)
    if not stash then
        lib.notify({ description = 'You can\'t open this.', type = 'error' })
        return
    end
    if GetResourceState('ox_inventory') == 'started' then
        exports.ox_inventory:openInventory('stash', stash)
    else
        lib.notify({ description = 'No inventory resource detected.', type = 'error' })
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

        if insideRoom then
            local hotel = findHotel(insideRoom.hotelId)
            local room  = findRoom(hotel, insideRoom.roomId)
            if hotel and room then
                local promptText, action

                if room.storage and distSq(room.storage, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    promptText, action = '[E] Open Storage', function() openStash(hotel, room, 'storage') end
                elseif room.safe and distSq(room.safe, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    promptText, action = '[E] Open Safe', function() openStash(hotel, room, 'safe') end
                elseif room.clothing and distSq(room.clothing, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    promptText, action = '[E] Change Clothes', function() openClothing(hotel, room) end
                elseif room.minibar and distSq(room.minibar, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    promptText, action = '[E] Minibar', function() openMinibar(hotel, room) end
                elseif room.interior and distSq(room.interior, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ
                    and (GetGameTimer() - enteredAt) > LEAVE_COOLDOWN_MS then
                    promptText, action = '[E] Leave Room', function() TriggerServerEvent('nex_hotels:server:leaveRoom') end
                end

                if promptText then
                    sleep = 0; handled = true
                    showPrompt(promptText)
                    if IsControlJustReleased(0, Config.InteractKey) then
                        hidePrompt(); action()
                    end
                end
            end
        else
            -- Front desks (any hotel)
            for _, hotel in ipairs(hotels) do
                if distSq(hotel.entrance, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    sleep = 0; handled = true
                    showPrompt(('[E] %s — Front Desk'):format(hotel.name))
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
                                    showPrompt(('[E] %s — %s'):format(elev.name, stop.label))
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

            -- Player's own rented room door (any room they have rented)
            if not handled and rental then
                local hotel = findHotel(rental.hotelId)
                local room  = findRoom(hotel, rental.roomId)
                if hotel and room and room.entry and distSq(room.entry, pcoords.x, pcoords.y, pcoords.z) < INT_DIST_SQ then
                    sleep = 0; handled = true
                    showPrompt('[E] Enter Your Room')
                    if IsControlJustReleased(0, Config.InteractKey) then
                        hidePrompt(); enterRoom(hotel, room)
                    end
                end
            end
        end

        if not handled then hidePrompt() end
        end  -- close `else` of targetActive

        Wait(sleep)
    end
end)

-- ─── private "your room" indicator (renter only) ────────────
-- Floats an upside-down cone over the rented room's door whenever the
-- player is outside their room AND within 50m of the door. Pulses gently.

CreateThread(function()
    while true do
        local sleep = 1000

        if rental and not insideRoom then
            local hotel; for _, h in ipairs(hotels) do if h.id == rental.hotelId then hotel = h; break end end
            local room
            if hotel then
                for _, r in ipairs(hotel.rooms) do if r.id == rental.roomId then room = r; break end end
            end

            if room and room.entry then
                local pcoords = GetEntityCoords(PlayerPedId())
                local dx = pcoords.x - room.entry.x
                local dy = pcoords.y - room.entry.y
                local dz = pcoords.z - room.entry.z
                local dist2 = dx*dx + dy*dy + dz*dz
                if dist2 < (50.0 * 50.0) then
                    sleep = 0
                    -- gentle pulse
                    local t = GetGameTimer() * 0.003
                    local pulse = 0.85 + math.sin(t) * 0.15
                    -- bobbing offset above the door
                    local zOff = 1.4 + math.sin(t) * 0.10
                    DrawMarker(
                        0,  -- upside-down cone
                        room.entry.x, room.entry.y, room.entry.z + zOff,
                        0, 0, 0,    -- direction
                        180.0, 0, 0, -- rotation (point down)
                        0.55 * pulse, 0.55 * pulse, 0.55 * pulse,
                        255, 255, 255, 200,
                        true,  -- bobbing
                        true,  -- face camera
                        2, false, nil, nil, false
                    )
                end
            end
        end

        Wait(sleep)
    end
end)

-- ─── internal action API (used by cl_target.lua) ────────────
-- File-local functions can't be reached from another file, so re-expose them
-- through internal client events. cl_target dispatches; cl_main handles.

AddEventHandler('nex_hotels:internal:openRent', function(hotelId)
    local h = findHotel(hotelId); if h then openRentMenu(h) end
end)

AddEventHandler('nex_hotels:internal:enterRoom', function(hotelId, roomId)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then enterRoom(h, r) end
end)

AddEventHandler('nex_hotels:internal:leaveRoom', function()
    if not insideRoom then return end
    if (GetGameTimer() - enteredAt) <= LEAVE_COOLDOWN_MS then return end
    TriggerServerEvent('nex_hotels:server:leaveRoom')
end)

AddEventHandler('nex_hotels:internal:openStash', function(hotelId, roomId, kind)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then openStash(h, r, kind) end
end)

AddEventHandler('nex_hotels:internal:openClothing', function(hotelId, roomId)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then openClothing(h, r) end
end)

AddEventHandler('nex_hotels:internal:openMinibar', function(hotelId, roomId)
    local h = findHotel(hotelId); local r = findRoom(h, roomId)
    if h and r then openMinibar(h, r) end
end)

AddEventHandler('nex_hotels:internal:openElevator', function(hotelId, elevId, currentStopId)
    local h = findHotel(hotelId); if not h or not h.elevators then return end
    local e; for _, x in ipairs(h.elevators) do if x.id == elevId then e = x; break end end
    if e then openFloorMenu(h, e, currentStopId) end
end)

-- Public read access for cl_target (it can't see the file-locals)
function NexHotels_GetState()
    return { rental = rental, insideRoom = insideRoom, enteredAt = enteredAt }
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
