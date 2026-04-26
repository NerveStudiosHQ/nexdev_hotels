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
        print("[nex_hotels] Config.Interact = 'target' but ox_target isn't started — falling back to textUI.")
        return
    end

    -- ─── zone bookkeeping ────────────────────────────────────
    -- worldZoneIds  : always-on, communal (front desks, elevator stops). ~3-30 per server.
    -- myRoomZoneId  : a single zone for the renter's OWN room door only — not 1-per-room
    --                 across all hotels (which would be 100+ zones every client raycasts).
    -- interiorZoneIds: in-room zones (storage / clothing / safe / minibar / leave),
    --                 only registered while the player is actually inside their room.
    local worldZoneIds = {}
    local interiorZoneIds = {}
    local myRoomZoneId = nil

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
                            name = ('nex_hotel_front_%d'):format(hotel.id),
                            label = ('%s — Front Desk'):format(hotel.name),
                            icon = 'fa-solid fa-bell-concierge',
                            distance = 2.0,
                            onSelect = function()
                                TriggerEvent('nex_hotels:internal:openRent', capturedHotel.id)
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
                                name = ('nex_hotel_elev_%d_%d_%d'):format(hotel.id, elev.id, stop.id),
                                label = ('%s — %s'):format(elev.name, stop.label),
                                icon = 'fa-solid fa-elevator',
                                distance = 2.0,
                                onSelect = function()
                                    TriggerEvent('nex_hotels:internal:openElevator',
                                        capturedHotel.id, capturedElev.id, capturedStop.id)
                                end,
                            },
                        })
                end
            end
        end
    end

    -- ─── my own rented room door (single zone, renter-only) ──
    local function clearMyRoomZone()
        if myRoomZoneId then
            pcall(exports.ox_target.removeZone, exports.ox_target, myRoomZoneId)
            myRoomZoneId = nil
        end
    end

    local function refreshMyRoomZone()
        clearMyRoomZone()
        local s = NexHotels_GetState and NexHotels_GetState() or {}
        if not s.rental then return end

        local hotels = _G.__nex_hotels_snapshot or {}
        local hotel; for _, h in ipairs(hotels) do if h.id == s.rental.hotelId then hotel = h; break end end
        if not hotel then return end
        local room; for _, r in ipairs(hotel.rooms) do if r.id == s.rental.roomId then room = r; break end end
        if not room or not room.entry then return end

        myRoomZoneId = addBox(room.entry, vec3(1.6, 1.6, 2.4), {
            {
                name = ('nex_hotel_my_room_%d_%d'):format(hotel.id, room.id),
                label = ('Enter Your Room — %s'):format(room.label),
                icon = 'fa-solid fa-door-open',
                distance = 1.8,
                canInteract = function()
                    local s2 = NexHotels_GetState and NexHotels_GetState() or {}
                    return s2.rental
                       and s2.rental.hotelId == hotel.id
                       and s2.rental.roomId == room.id
                       and not s2.insideRoom
                end,
                onSelect = function()
                    TriggerEvent('nex_hotels:internal:enterRoom', hotel.id, room.id)
                end,
            },
        })
    end

    -- ─── inside the rented room ─────────────────────────────
    local function rebuildInteriorZones(hotelId, roomId)
        clearZones(interiorZoneIds)

        local hotels = _G.__nex_hotels_snapshot or {}
        local hotel; for _, h in ipairs(hotels) do if h.id == hotelId then hotel = h; break end end
        if not hotel then return end
        local room; for _, r in ipairs(hotel.rooms) do if r.id == roomId then room = r; break end end
        if not room then return end

        local function add(coord, size, name, label, icon, fire)
            if not coord then return end
            interiorZoneIds[#interiorZoneIds + 1] = addBox(coord, size, {
                {
                    name = name, label = label, icon = icon, distance = 1.6,
                    onSelect = fire,
                },
            })
        end

        add(room.storage,  vec3(1.4, 1.4, 2.0),
            ('nex_hotel_storage_%d_%d'):format(hotel.id, room.id),
            'Open Storage', 'fa-solid fa-box',
            function() TriggerEvent('nex_hotels:internal:openStash', hotel.id, room.id, 'storage') end)

        add(room.safe,     vec3(1.2, 1.2, 1.8),
            ('nex_hotel_safe_%d_%d'):format(hotel.id, room.id),
            'Open Safe', 'fa-solid fa-lock',
            function() TriggerEvent('nex_hotels:internal:openStash', hotel.id, room.id, 'safe') end)

        add(room.clothing, vec3(1.4, 1.4, 2.2),
            ('nex_hotel_cloth_%d_%d'):format(hotel.id, room.id),
            'Wardrobe', 'fa-solid fa-shirt',
            function() TriggerEvent('nex_hotels:internal:openClothing', hotel.id, room.id) end)

        add(room.minibar,  vec3(1.4, 1.4, 1.8),
            ('nex_hotel_mini_%d_%d'):format(hotel.id, room.id),
            'Minibar', 'fa-solid fa-mug-hot',
            function() TriggerEvent('nex_hotels:internal:openMinibar', hotel.id, room.id) end)

        -- Leave point at the interior spawn — gated by the cooldown so it
        -- doesn't fire on the same E-press that brought the player in.
        if room.interior then
            interiorZoneIds[#interiorZoneIds + 1] = addBox(
                room.interior, vec3(1.4, 1.4, 2.4), {
                    {
                        name = ('nex_hotel_leave_%d_%d'):format(hotel.id, room.id),
                        label = 'Leave Room',
                        icon = 'fa-solid fa-door-closed',
                        distance = 1.6,
                        canInteract = function()
                            local s = NexHotels_GetState and NexHotels_GetState() or {}
                            return s.insideRoom
                               and s.insideRoom.hotelId == hotel.id
                               and s.insideRoom.roomId == room.id
                               and (GetGameTimer() - (s.enteredAt or 0)) > 2000
                        end,
                        onSelect = function()
                            TriggerEvent('nex_hotels:internal:leaveRoom')
                        end,
                    },
                })
        end
    end

    -- ─── wire to game events ────────────────────────────────
    AddEventHandler('nex_hotels:client:sync', function(data)
        rebuildWorldZones(data or _G.__nex_hotels_snapshot or {})
        refreshMyRoomZone()  -- room coords might have changed
    end)

    -- Setup / teardown for the renter's own door zone
    RegisterNetEvent('nex_hotels:client:setRental',     refreshMyRoomZone)
    RegisterNetEvent('nex_hotels:client:clearRental',   clearMyRoomZone)
    RegisterNetEvent('nex_hotels:client:exitToHallway', refreshMyRoomZone)

    AddEventHandler('nex_hotels:client:enterRoomZones', function(hotelId, roomId)
        rebuildInteriorZones(hotelId, roomId)
    end)

    AddEventHandler('nex_hotels:client:exitRoomZones', function()
        clearZones(interiorZoneIds)
    end)

    AddEventHandler('onResourceStop', function(resource)
        if resource ~= GetCurrentResourceName() then return end
        clearZones(worldZoneIds)
        clearZones(interiorZoneIds)
        clearMyRoomZone()
    end)

    -- Initial build using whatever snapshot already arrived
    rebuildWorldZones(_G.__nex_hotels_snapshot or {})
    refreshMyRoomZone()
end)
