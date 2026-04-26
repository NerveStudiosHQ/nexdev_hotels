-- ═══════════════════════════════════════════════════════════
-- HOTELS ADMIN UI BRIDGE
-- /hoteladmin opens the React/Vite NUI in web/build.
-- All "set X to my position" actions capture player coords here,
-- then forward the full payload to the server.
-- ═══════════════════════════════════════════════════════════

local nuiOpen = false

local function getPlayerCoords()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    return { x = c.x, y = c.y, z = c.z, heading = GetEntityHeading(ped) }
end

-- Snapshot is owned + kept fresh by cl_main.lua via _G.__nex_hotels_snapshot
local function snapshot() return _G.__nex_hotels_snapshot or {} end

local function openNui()
    nuiOpen = true
    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'open', data = { hotels = snapshot() } })
end

local function closeNui()
    if not nuiOpen then return end
    nuiOpen = false
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'close' })
end

-- Server tells us to open
RegisterNetEvent('nex_hotels:client:openAdmin', function(data)
    _G.__nex_hotels_snapshot = data or {}
    openNui()
end)

-- Push fresh data into the UI when the server broadcasts a sync while admin is open.
-- (cl_main owns the actual `nex_hotels:client:sync` net event registration.)
AddEventHandler('nex_hotels:client:sync', function(_)
    if nuiOpen then
        SendNUIMessage({ action = 'sync', data = { hotels = snapshot() } })
    end
end)

-- ─── NUI callbacks ──────────────────────────────────────────

RegisterNUICallback('close', function(_, cb)
    closeNui(); cb({ ok = true })
end)

RegisterNUICallback('createHotel', function(data, cb)
    local entrance = getPlayerCoords()
    TriggerServerEvent('nex_hotels:server:admin:createHotel', {
        name = data.name,
        entrance = entrance,
        exit = entrance,
        blip = data.blip and {
            sprite = data.blip.sprite or 475,
            color  = data.blip.color  or 13,
            scale  = data.blip.scale  or 0.9,
            label  = data.name,
        } or nil,
    })
    cb({ ok = true })
end)

RegisterNUICallback('updateHotel', function(data, cb)
    local patch = {}
    if data.name then patch.name = data.name end
    if data.set_entrance then patch.entrance = getPlayerCoords() end
    if data.set_exit     then patch.exit     = getPlayerCoords() end
    if data.blip ~= nil  then patch.blip = data.blip end
    if data.description ~= nil then patch.description = data.description end
    TriggerServerEvent('nex_hotels:server:admin:updateHotel', data.id, patch)
    cb({ ok = true })
end)

RegisterNUICallback('deleteHotel', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:deleteHotel', data.id)
    cb({ ok = true })
end)

RegisterNUICallback('createRoom', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:createRoom', data.hotelId, {
        label        = data.label,
        price        = data.price,
        floor_number = data.floor_number,
        room_number  = data.room_number,
        entry        = getPlayerCoords(),
    })
    cb({ ok = true })
end)

RegisterNUICallback('updateRoom', function(data, cb)
    local patch = {}
    if data.label       ~= nil then patch.label       = data.label end
    if data.price       ~= nil then patch.price       = data.price end
    if data.unlock_price~= nil then patch.unlock_price= data.unlock_price end
    if data.floor_number~= nil then patch.floor_number= data.floor_number end
    if data.room_number ~= nil then patch.room_number = data.room_number end
    if data.range       ~= nil then patch.range       = data.range end
    if data.set_entry    then patch.entry    = getPlayerCoords() end
    if data.set_interior then patch.interior = getPlayerCoords() end
    if data.set_storage  then patch.storage  = getPlayerCoords() end
    if data.set_clothing then patch.clothing = getPlayerCoords() end
    if data.set_safe     then patch.safe     = getPlayerCoords() end
    if data.set_minibar  then patch.minibar  = getPlayerCoords() end
    TriggerServerEvent('nex_hotels:server:admin:updateRoom', data.hotelId, data.roomId, patch)
    cb({ ok = true })
end)

RegisterNUICallback('deleteRoom', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:deleteRoom', data.hotelId, data.roomId)
    cb({ ok = true })
end)

RegisterNUICallback('createElevator', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:createElevator', data.hotelId, data.name)
    cb({ ok = true })
end)

RegisterNUICallback('updateElevator', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:updateElevator', data.hotelId, data.elevatorId, data.name)
    cb({ ok = true })
end)

RegisterNUICallback('deleteElevator', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:deleteElevator', data.hotelId, data.elevatorId)
    cb({ ok = true })
end)

RegisterNUICallback('createStop', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:createStop', data.hotelId, data.elevatorId, {
        label = data.label,
        coords = getPlayerCoords(),
        sort_order = data.sort_order,
    })
    cb({ ok = true })
end)

RegisterNUICallback('updateStop', function(data, cb)
    local patch = {}
    if data.label ~= nil then patch.label = data.label end
    if data.sort_order ~= nil then patch.sort_order = data.sort_order end
    if data.set_coords then patch.coords = getPlayerCoords() end
    TriggerServerEvent('nex_hotels:server:admin:updateStop', data.hotelId, data.elevatorId, data.stopId, patch)
    cb({ ok = true })
end)

RegisterNUICallback('deleteStop', function(data, cb)
    TriggerServerEvent('nex_hotels:server:admin:deleteStop', data.hotelId, data.elevatorId, data.stopId)
    cb({ ok = true })
end)

RegisterNUICallback('teleport', function(data, cb)
    -- Useful for jumping to an entry/door coord while editing
    if data and data.x and data.y and data.z then
        local ped = PlayerPedId()
        SetEntityCoords(ped, data.x + 0.0, data.y + 0.0, data.z + 0.0, false, false, false, false)
        if data.heading then SetEntityHeading(ped, data.heading + 0.0) end
    end
    cb({ ok = true })
end)
