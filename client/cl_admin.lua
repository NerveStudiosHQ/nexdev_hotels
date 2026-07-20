-- ═══════════════════════════════════════════════════════════
-- HOTELS ADMIN UI BRIDGE
-- /hoteladmin opens the React/Vite NUI in web/build.
-- All "set X to my position" actions capture player coords here,
-- then forward the full payload to the server.
-- ═══════════════════════════════════════════════════════════

local nuiOpen = false
-- 'admin' = full /hoteladmin panel | 'owner' = /myhotel panel filtered to manageable hotels
local nuiMode  = 'admin'
-- When in owner mode, this is the filtered list pushed by the server.
local ownerSnapshot = nil

local function getPlayerCoords()
    local ped = PlayerPedId()
    local c = GetEntityCoords(ped)
    return { x = c.x, y = c.y, z = c.z, heading = GetEntityHeading(ped) }
end

-- Snapshot is owned + kept fresh by cl_main.lua via _G.__nexdev_hotels_snapshot.
-- In owner mode we substitute the server-filtered list so the sidebar never
-- shows hotels the player can't manage.
local function snapshot()
    if nuiMode == 'owner' and ownerSnapshot then return ownerSnapshot end
    return _G.__nexdev_hotels_snapshot or {}
end

-- Server-pushed feature flags (e.g. hotelOwnership). Cached so admin reopens use it.
local clientConfig = {}
RegisterNetEvent('nexdev_hotels:client:config', function(c)
    clientConfig = c or {}
    if nuiOpen then
        SendNUIMessage({ action = 'config', data = clientConfig })
    end
end)

local function openNui()
    nuiOpen = true
    SetNuiFocus(true, true)
    SendNUIMessage({ action = 'setLocale', data = LocaleUI() })
    SendNUIMessage({
        action = 'open',
        data = { hotels = snapshot(), config = clientConfig, mode = nuiMode },
    })
end

local function closeNui()
    if not nuiOpen then return end
    nuiOpen = false
    nuiMode  = 'admin'
    ownerSnapshot = nil
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'close' })
end

-- Server tells us to open the admin panel.
RegisterNetEvent('nexdev_hotels:client:openAdmin', function(data)
    _G.__nexdev_hotels_snapshot = data or {}
    nuiMode = 'admin'
    ownerSnapshot = nil
    openNui()
end)

-- Server tells us to open the owner panel with a pre-filtered hotel list.
RegisterNetEvent('nexdev_hotels:client:openOwner', function(data)
    nuiMode = 'owner'
    ownerSnapshot = data or {}
    openNui()
end)

-- Push fresh data into the UI when the server broadcasts a sync while admin is open.
-- IMPORTANT: read from the `data` arg, NOT from `_G.__nexdev_hotels_snapshot`. Because
-- cl_admin.lua loads alphabetically BEFORE cl_main.lua, our handler runs first —
-- the global hasn't been updated yet at this point. Using `data` always gets fresh.
AddEventHandler('nexdev_hotels:client:sync', function(data)
    if not nuiOpen then return end
    if nuiMode == 'owner' then
        -- In owner mode, the initial open carries a server-filtered list. On
        -- subsequent syncs (e.g. an admin renamed a room you own), keep the
        -- same hotel IDs visible but refresh their contents from the broadcast.
        -- A fresh ownership grant won't appear until the player reopens — that's
        -- a deliberate trade-off vs. asking the server every sync.
        local allowed = {}
        for _, h in ipairs(ownerSnapshot or {}) do allowed[h.id] = true end
        local filtered = {}
        for _, h in ipairs(data or {}) do
            if allowed[h.id] then filtered[#filtered + 1] = h end
        end
        ownerSnapshot = filtered
        SendNUIMessage({ action = 'sync', data = { hotels = filtered } })
    else
        SendNUIMessage({ action = 'sync', data = { hotels = data or {} } })
    end
end)

-- ─── NUI callbacks ──────────────────────────────────────────

RegisterNUICallback('close', function(_, cb)
    closeNui(); cb({ ok = true })
end)

RegisterNUICallback('createHotel', function(data, cb)
    local entrance = getPlayerCoords()
    TriggerServerEvent('nexdev_hotels:server:admin:createHotel', {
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
    if data.name             then patch.name             = data.name end
    if data.description      ~= nil then patch.description      = data.description end
    if data.image            ~= nil then patch.image            = data.image end
    if data.room_description ~= nil then patch.room_description = data.room_description end
    if data.room_image       ~= nil then patch.room_image       = data.room_image end
    if data.retail_price     ~= nil then patch.retail_price     = data.retail_price end
    if data.interior_type    ~= nil then patch.interior_type    = data.interior_type end

    if data.set_entrance then patch.entrance = getPlayerCoords() end
    if data.set_exit     then patch.exit     = getPlayerCoords() end

    if data.blip ~= nil then patch.blip = data.blip end  -- false=clear, table=set
    if data.ped  ~= nil then
        if data.ped == false then
            patch.ped = false  -- explicit clear
        elseif type(data.ped) == 'table' then
            -- Optionally capture player position into the ped data
            if data.set_ped_position then
                local c = getPlayerCoords()
                data.ped.x, data.ped.y, data.ped.z, data.ped.heading = c.x, c.y, c.z, c.heading
            end
            patch.ped = data.ped
        end
    end

    TriggerServerEvent('nexdev_hotels:server:admin:updateHotel', data.id, patch)
    cb({ ok = true })
end)

RegisterNUICallback('deleteHotel', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:deleteHotel', data.id)
    cb({ ok = true })
end)

RegisterNUICallback('createRoom', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:createRoom', data.hotelId, {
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
    -- Coord objects come straight from the in-world position picker. Each is a
    -- full {x, y, z, heading?} captured the moment the admin pressed E, NOT
    -- their position at save-time (which would always be wherever the modal is
    -- physically open, useless for setting a coord across the room).
    if type(data.entry)    == 'table' then patch.entry    = data.entry end
    if type(data.interior) == 'table' then patch.interior = data.interior end
    if type(data.storage)  == 'table' then patch.storage  = data.storage end
    if type(data.clothing) == 'table' then patch.clothing = data.clothing end
    if type(data.safe)     == 'table' then patch.safe     = data.safe end
    if type(data.minibar)  == 'table' then patch.minibar  = data.minibar end
    -- door_object is an array of model names (strings) and/or hash numbers.
    -- An empty array clears all doors; omitting leaves the existing list alone.
    if data.door_object ~= nil and type(data.door_object) == 'table' then
        patch.door_object = data.door_object
    end
    TriggerServerEvent('nexdev_hotels:server:admin:updateRoom', data.hotelId, data.roomId, patch)
    cb({ ok = true })
end)

RegisterNUICallback('deleteRoom', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:deleteRoom', data.hotelId, data.roomId)
    cb({ ok = true })
end)

RegisterNUICallback('createElevator', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:createElevator', data.hotelId, data.name)
    cb({ ok = true })
end)

RegisterNUICallback('updateElevator', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:updateElevator', data.hotelId, data.elevatorId, data.name)
    cb({ ok = true })
end)

RegisterNUICallback('deleteElevator', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:deleteElevator', data.hotelId, data.elevatorId)
    cb({ ok = true })
end)

RegisterNUICallback('createStop', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:createStop', data.hotelId, data.elevatorId, {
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
    TriggerServerEvent('nexdev_hotels:server:admin:updateStop', data.hotelId, data.elevatorId, data.stopId, patch)
    cb({ ok = true })
end)

RegisterNUICallback('deleteStop', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:deleteStop', data.hotelId, data.elevatorId, data.stopId)
    cb({ ok = true })
end)

-- ─── Door picker (raycast from camera) ───────────────────────
-- Continuously raycasts while picker is active, draws a glowing outline on the
-- prop you're aiming at + a marker at the hit point + 3D label showing the model.
-- Press E to capture (model hash + exact world coords), BACKSPACE to cancel.

--- Returns `hit, entity, coords` from a single camera raycast.
local function rayFromCamera(distance)
    local cam = GetGameplayCamCoord()
    local rot = GetGameplayCamRot(2)
    local rx, rz = math.rad(rot.x), math.rad(rot.z)
    local cosX = math.abs(math.cos(rx))
    local fwd = vector3(-math.sin(rz) * cosX, math.cos(rz) * cosX, math.sin(rx))
    local endP = cam + fwd * distance
    local h = StartExpensiveSynchronousShapeTestLosProbe(
        cam.x, cam.y, cam.z,
        endP.x, endP.y, endP.z,
        -1, PlayerPedId(), 0
    )
    local _, hit, hitCoords, _, entity = GetShapeTestResult(h)
    if hit == 1 and entity and entity ~= 0 then
        return true, entity, hitCoords
    end
    return false, 0, vector3(0, 0, 0)
end

local function draw3DText(x, y, z, text)
    local cam = GetGameplayCamCoord()
    local dist = #(vector3(cam.x, cam.y, cam.z) - vector3(x, y, z))
    if dist > 18.0 then return end
    local scale = math.max(0.30, 1.2 / (dist + 0.5))
    SetDrawOrigin(x, y, z, 0)
    SetTextScale(scale * 0.8, scale)
    SetTextFont(4)
    SetTextProportional(true)
    SetTextColour(255, 255, 255, 215)
    SetTextOutline()
    SetTextEntry('STRING')
    SetTextCentre(true)
    AddTextComponentString(text)
    DrawText(0, 0)
    ClearDrawOrigin()
end

RegisterNUICallback('pickDoor', function(_, cb)
    if not nuiOpen then cb({ ok = false }); return end
    local previousFocus = nuiOpen
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'pickerActive', data = { kind = 'door' } })

    CreateThread(function()
        local deadline = GetGameTimer() + 60000
        local picked, cancelled = nil, false
        local lastEntity = 0

        while GetGameTimer() < deadline and not cancelled and not picked do
            -- Disable controls that would cause unwanted actions while picking:
            -- left click = attack/fire, right click = aim, also disable melee + scroll-wheel weapon swap
            DisableControlAction(0, 24,  true)  -- INPUT_ATTACK         (left click)
            DisableControlAction(0, 25,  true)  -- INPUT_AIM            (right click)
            DisableControlAction(0, 257, true)  -- INPUT_ATTACK2
            DisableControlAction(0, 263, true)  -- INPUT_MELEE_ATTACK1
            DisableControlAction(0, 264, true)  -- INPUT_MELEE_ATTACK2
            DisableControlAction(0, 140, true)  -- INPUT_MELEE_ATTACK_LIGHT
            DisableControlAction(0, 141, true)  -- INPUT_MELEE_ATTACK_HEAVY
            DisableControlAction(0, 142, true)  -- INPUT_MELEE_ATTACK_ALTERNATE
            DisableControlAction(0, 37,  true)  -- INPUT_SELECT_WEAPON  (Tab)
            DisableControlAction(0, 75,  true)  -- INPUT_VEH_EXIT       (F)

            local hit, entity, coords = rayFromCamera(12.0)

            -- Toggle outline only when the aimed entity changes (smooth transitions)
            if entity ~= lastEntity then
                if lastEntity ~= 0 and DoesEntityExist(lastEntity) then
                    SetEntityDrawOutline(lastEntity, false)
                end
                if hit and DoesEntityExist(entity) then
                    SetEntityDrawOutline(entity, true)
                    SetEntityDrawOutlineColor(0, 220, 255, 220)  -- cyan
                end
                lastEntity = entity
            end

            -- Visual cues at the hit point
            if hit then
                DrawMarker(28, coords.x, coords.y, coords.z,
                    0, 0, 0, 0, 0, 0,
                    0.18, 0.18, 0.18,
                    0, 220, 255, 180,
                    false, false, 2, true, nil, nil, false)

                local ec = GetEntityCoords(entity)
                local model = GetEntityModel(entity)
                draw3DText(ec.x, ec.y, ec.z + 0.6, ('Door  ·  hash %d'):format(model))
            end

            BeginTextCommandDisplayHelp('STRING')
            if hit then
                AddTextComponentSubstringPlayerName('~INPUT_ATTACK~ Capture this door     ~INPUT_FRONTEND_DELETE~ Cancel')
            else
                AddTextComponentSubstringPlayerName('Aim at a door     ~INPUT_FRONTEND_DELETE~ Cancel')
            end
            EndTextCommandDisplayHelp(0, false, true, -1)

            -- Use DisabledControlJustPressed since we disabled the underlying control above
            if IsDisabledControlJustPressed(0, 24) and hit then  -- left click
                local ec = GetEntityCoords(entity)
                picked = {
                    hash = GetEntityModel(entity),
                    x = ec.x, y = ec.y, z = ec.z,
                }
            elseif IsControlJustPressed(0, 177) then  -- BACKSPACE
                cancelled = true
            end

            Wait(0)
        end

        -- Cleanup outline on whichever entity was last hovered
        if lastEntity ~= 0 and DoesEntityExist(lastEntity) then
            SetEntityDrawOutline(lastEntity, false)
        end

        if previousFocus then SetNuiFocus(true, true) end
        SendNUIMessage({ action = 'pickerDone', data = { door = picked or false } })
        cb({ ok = picked ~= nil, door = picked })
    end)
end)

RegisterNUICallback('pickCoord', function(data, cb)
    if not nuiOpen then cb({ ok = false }); return end
    local label = (data and data.label) or 'this position'
    local previousFocus = nuiOpen
    SetNuiFocus(false, false)
    SendNUIMessage({ action = 'pickerActive', data = { kind = 'coord' } })

    CreateThread(function()
        local deadline = GetGameTimer() + 60000
        local picked, cancelled = nil, false

        while GetGameTimer() < deadline and not cancelled and not picked do
            -- Disable the controls our keys overlap with, so the player doesn't
            -- accidentally enter a vehicle / fire a gun / cycle weapons mid-pick.
            DisableControlAction(0, 38,  true)  -- INPUT_PICKUP   (E — confirm)
            DisableControlAction(0, 24,  true)  -- INPUT_ATTACK
            DisableControlAction(0, 25,  true)  -- INPUT_AIM
            DisableControlAction(0, 75,  true)  -- INPUT_VEH_EXIT (F)
            DisableControlAction(0, 23,  true)  -- INPUT_ENTER    (F)
            DisableControlAction(0, 37,  true)  -- INPUT_SELECT_WEAPON

            local ped = PlayerPedId()
            local c = GetEntityCoords(ped)

            -- Cyan ground marker at player's feet so they can see exactly what
            -- the captured XYZ will be — good for fine-tuning placement.
            DrawMarker(1,
                c.x, c.y, c.z - 0.97,
                0, 0, 0, 0, 0, 0,
                0.6, 0.6, 0.4,
                0, 220, 255, 120,
                false, false, 2, false, nil, nil, false)

            BeginTextCommandDisplayHelp('STRING')
            AddTextComponentSubstringPlayerName(
                ('~INPUT_PICKUP~ Capture %s     ~INPUT_FRONTEND_DELETE~ Cancel'):format(label)
            )
            EndTextCommandDisplayHelp(0, false, true, -1)

            if IsDisabledControlJustPressed(0, 38) then
                picked = {
                    x = c.x, y = c.y, z = c.z,
                    heading = GetEntityHeading(ped),
                }
            elseif IsControlJustPressed(0, 177) then  -- BACKSPACE
                cancelled = true
            end

            Wait(0)
        end

        if previousFocus then SetNuiFocus(true, true) end
        SendNUIMessage({ action = 'pickerDone', data = { coord = picked or false } })
        cb({ ok = picked ~= nil, coord = picked })
    end)
end)

-- ─── Ownership (admin-only NUI callbacks) ───────────────────

RegisterNUICallback('setHotelJob', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:setHotelJob', data.id, data.job_name or '')
    cb({ ok = true })
end)

RegisterNUICallback('assignOwner', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:assignOwner', data.id, tonumber(data.targetSource))
    cb({ ok = true })
end)

RegisterNUICallback('clearOwner', function(data, cb)
    TriggerServerEvent('nexdev_hotels:server:admin:clearOwner', data.id)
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
