-- ═══════════════════════════════════════════════════════════
-- ox_target INTEGRATION
-- Registers eye-tracking zones for front desks, rented room doors,
-- elevators, and in-room interactions. Disabled when Config.UseTarget
-- is false; the textUI loop in cl_main handles things instead.
-- ═══════════════════════════════════════════════════════════

if Config.Interact ~= 'target' then return end

CreateThread(function()
    -- Wait briefly for ox_target to come up after a server boot.
    -- If it never does, fall back to textUI silently — cl_main's loop will run
    -- because it also checks ox_target's state, not just the config flag.
    local deadline = GetGameTimer() + 10000
    while GetResourceState('ox_target') ~= 'started' and GetGameTimer() < deadline do Wait(500) end
    if GetResourceState('ox_target') ~= 'started' then
        print("[nexdev_hotels] Config.Interact = 'target' but ox_target isn't started — falling back to textUI.")
        return
    end

    -- ─── zone bookkeeping ────────────────────────────────────
    -- worldZoneIds  : always-on, communal (front desks, elevator stops). ~3-30 per server.
    -- myRoomZoneId  : a single zone for the renter's OWN room door only — not 1-per-room
    --                 across all hotels (which would be 100+ zones every client raycasts).
    -- (interior zones live in `interiorZoneIdsByHotel` further down — they're
    -- now always-on per rental and gated by canInteract instead of mounted/
    -- unmounted on enter/exit events.)
    local worldZoneIds = {}
    local myRoomZoneIds = {}  -- [hotelId] = zoneId — one per rented hotel

    local function clearZones(list)
        for _, id in ipairs(list) do
            pcall(exports.ox_target.removeZone, exports.ox_target, id)
        end
        for k in pairs(list) do list[k] = nil end
    end

    local function addBox(coords, size, options)
        local id = exports.ox_target:addBoxZone({
            coords = vec3(coords.x + 0.0, coords.y + 0.0, coords.z + 0.0),
            size = size,
            rotation = 0.0,
            debug = Config.Debug,
            options = options,
        })
        return id
    end

    -- ─── world (always-on) ──────────────────────────────────
    local function rebuildWorldZones(hotels)
        clearZones(worldZoneIds)

        for _, hotel in ipairs(hotels) do
            local capturedHotel = hotel

            -- Front desk
            if hotel.entrance then
                worldZoneIds[#worldZoneIds + 1] = addBox(
                    hotel.entrance, vec3(2.0, 2.0, 2.5), {
                        {
                            name = ('nexdev_hotel_front_%d'):format(hotel.id),
                            label = L('target.front_desk', hotel.name),
                            icon = 'fa-solid fa-bell-concierge',
                            distance = 2.0,
                            onSelect = function()
                                TriggerEvent('nexdev_hotels:internal:openRent', capturedHotel.id)
                            end,
                        },
                    })
            end

            -- Elevator stops
            for _, elev in ipairs(hotel.elevators or {}) do
                local capturedElev = elev
                for _, stop in ipairs(elev.stops or {}) do
                    local capturedStop = stop
                    worldZoneIds[#worldZoneIds + 1] = addBox(
                        stop.coords, vec3(2.0, 2.0, 3.0), {
                            {
                                name = ('nexdev_hotel_elev_%d_%d_%d'):format(hotel.id, elev.id, stop.id),
                                label = ('%s — %s'):format(elev.name, stop.label),
                                icon = 'fa-solid fa-elevator',
                                distance = 2.0,
                                onSelect = function()
                                    TriggerEvent('nexdev_hotels:internal:openElevator',
                                        capturedHotel.id, capturedElev.id, capturedStop.id)
                                end,
                            },
                        })
                end
            end
        end
    end

    -- ─── my own rented room doors (one zone per rented hotel, renter-only) ──
    local function clearOneMyRoomZone(hotelId)
        local id = myRoomZoneIds[hotelId]
        if id then
            pcall(exports.ox_target.removeZone, exports.ox_target, id)
            myRoomZoneIds[hotelId] = nil
        end
    end

    local function clearAllMyRoomZones()
        for hotelId in pairs(myRoomZoneIds) do clearOneMyRoomZone(hotelId) end
    end

    local function addMyRoomZoneFor(_hotelId, _roomId)
        -- Renter door interaction is entirely handled by the floating [E]
        -- indicator + direct E-key polling in cl_main. No target zone needed.
    end

    --- Reconcile: ensure exactly one zone per rented hotel.
    local function refreshAllMyRoomZones()
        local s = NexHotels_GetState and NexHotels_GetState() or {}
        local mine = s.access or s.rentals or {}
        -- Drop stale zones (rented elsewhere, then rental ended)
        for hotelId in pairs(myRoomZoneIds) do
            if not mine[hotelId] then clearOneMyRoomZone(hotelId) end
        end
        -- Add / refresh active ones
        for hotelId, rooms in pairs(mine) do
            for roomId in pairs(rooms) do
                addMyRoomZoneFor(hotelId, roomId)
            end
        end
    end

    -- ─── in-room interactions (per rental, always-on) ─────────
    -- One zone-set per rented hotel: storage, safe, wardrobe, minibar.
    -- canInteract gates by current rental ownership so other players walking
    -- through the room never see the options.
    local interiorZoneIdsByHotel = {}  -- [hotelId][roomId] = { zoneId, zoneId, ... }

    local function removeZoneList(list)
        for _, id in ipairs(list) do
            pcall(exports.ox_target.removeZone, exports.ox_target, id)
        end
    end

    -- Clear one room's interior zones, or (roomId nil) every room at the hotel.
    local function clearInteriorFor(hotelId, roomId)
        local byRoom = interiorZoneIdsByHotel[hotelId]
        if not byRoom then return end
        if roomId ~= nil then
            if byRoom[roomId] then removeZoneList(byRoom[roomId]); byRoom[roomId] = nil end
            if next(byRoom) == nil then interiorZoneIdsByHotel[hotelId] = nil end
        else
            for _, list in pairs(byRoom) do removeZoneList(list) end
            interiorZoneIdsByHotel[hotelId] = nil
        end
    end

    local function clearAllInterior()
        for hotelId in pairs(interiorZoneIdsByHotel) do clearInteriorFor(hotelId) end
    end

    local function buildInteriorFor(hotelId, roomId)
        clearInteriorFor(hotelId, roomId)

        local hotels = _G.__nexdev_hotels_snapshot or {}
        local hotel; for _, h in ipairs(hotels) do if h.id == hotelId then hotel = h; break end end
        if not hotel then return end
        local room; for _, r in ipairs(hotel.rooms) do if r.id == roomId then room = r; break end end
        if not room then return end

        local list = {}
        local function isMine()
            local s = NexHotels_GetState and NexHotels_GetState() or {}
            local mine = s.access and s.access[hotelId]
            return mine ~= nil and mine[roomId] ~= nil
        end

        local function add(coord, size, name, label, icon, fire)
            if not coord then return end
            list[#list + 1] = addBox(coord, size, {
                {
                    name = name, label = label, icon = icon, distance = 1.6,
                    canInteract = isMine,
                    onSelect = fire,
                },
            })
        end

        add(room.storage,  vec3(1.4, 1.4, 2.0),
            ('nexdev_hotel_storage_%d_%d'):format(hotel.id, room.id),
            L('target.open_storage'), 'fa-solid fa-box',
            function() TriggerEvent('nexdev_hotels:internal:openStash', hotel.id, room.id, 'storage') end)

        add(room.safe,     vec3(1.2, 1.2, 1.8),
            ('nexdev_hotel_safe_%d_%d'):format(hotel.id, room.id),
            L('target.open_safe'), 'fa-solid fa-lock',
            function() TriggerEvent('nexdev_hotels:internal:openStash', hotel.id, room.id, 'safe') end)

        add(room.clothing, vec3(1.4, 1.4, 2.2),
            ('nexdev_hotel_cloth_%d_%d'):format(hotel.id, room.id),
            L('target.wardrobe'), 'fa-solid fa-shirt',
            function() TriggerEvent('nexdev_hotels:internal:openClothing', hotel.id, room.id) end)

        add(room.minibar,  vec3(1.4, 1.4, 1.8),
            ('nexdev_hotel_mini_%d_%d'):format(hotel.id, room.id),
            L('target.minibar'), 'fa-solid fa-mug-hot',
            function() TriggerEvent('nexdev_hotels:internal:openMinibar', hotel.id, room.id) end)

        interiorZoneIdsByHotel[hotelId] = interiorZoneIdsByHotel[hotelId] or {}
        interiorZoneIdsByHotel[hotelId][roomId] = list
    end

    --- Reconcile: ensure interior zones are registered for every rented room.
    local function refreshAllInterior()
        local s = NexHotels_GetState and NexHotels_GetState() or {}
        local mine = s.access or s.rentals or {}
        -- Drop stale ones (hotel no longer held, or that specific room released)
        for hotelId, byRoom in pairs(interiorZoneIdsByHotel) do
            local mineRooms = mine[hotelId]
            if not mineRooms then
                clearInteriorFor(hotelId)
            else
                for roomId in pairs(byRoom) do
                    if not mineRooms[roomId] then clearInteriorFor(hotelId, roomId) end
                end
            end
        end
        -- Add / refresh active ones
        for hotelId, rooms in pairs(mine) do
            for roomId in pairs(rooms) do
                buildInteriorFor(hotelId, roomId)
            end
        end
    end

    -- ─── wire to game events ────────────────────────────────
    AddEventHandler('nexdev_hotels:client:sync', function(data)
        rebuildWorldZones(data or _G.__nexdev_hotels_snapshot or {})
        refreshAllMyRoomZones()
        refreshAllInterior()  -- room.storage/safe/clothing/minibar coords might have changed
    end)

    RegisterNetEvent('nexdev_hotels:client:setRental', function(hotelId, roomId, _)
        addMyRoomZoneFor(hotelId, roomId)
        buildInteriorFor(hotelId, roomId)
    end)
    RegisterNetEvent('nexdev_hotels:client:setKey', function(hotelId, roomId, _)
        addMyRoomZoneFor(hotelId, roomId)
        buildInteriorFor(hotelId, roomId)
    end)
    RegisterNetEvent('nexdev_hotels:client:clearRental', function(hotelId, roomId, _)
        if roomId ~= nil then
            clearInteriorFor(hotelId, roomId)
        else
            clearOneMyRoomZone(hotelId)
            clearInteriorFor(hotelId)
        end
    end)
    RegisterNetEvent('nexdev_hotels:client:clearKey', function(hotelId, roomId)
        clearInteriorFor(hotelId, roomId)
    end)
    RegisterNetEvent('nexdev_hotels:client:clearAllRentals', function()
        clearAllMyRoomZones()
        clearAllInterior()
    end)
    RegisterNetEvent('nexdev_hotels:client:clearAllKeys', function()
        clearAllMyRoomZones()
        clearAllInterior()
    end)

    AddEventHandler('onResourceStop', function(resource)
        if resource ~= GetCurrentResourceName() then return end
        clearZones(worldZoneIds)
        clearAllMyRoomZones()
        clearAllInterior()
    end)

    -- Initial build using whatever snapshot already arrived
    rebuildWorldZones(_G.__nexdev_hotels_snapshot or {})
    refreshAllMyRoomZones()
    refreshAllInterior()
end)
