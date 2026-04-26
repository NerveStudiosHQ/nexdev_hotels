-- ═══════════════════════════════════════════════════════════
-- HOTEL ROOM DOOR LOCKING
-- Every client locks every hotel room's door object using GTA's
-- native door system. Players enter their room via the [E] prompt
-- + teleport, so doors stay locked for everyone — purely for
-- immersion (other players can't open the door and walk in).
-- ═══════════════════════════════════════════════════════════

local addedDoors = {}  -- [doorKey] = true  (already registered with door system)

local function ensureDoorLocked(hotelId, roomId, doorName, entry)
    if not entry or not doorName then return end
    local hash = type(doorName) == 'string' and joaat(doorName) or doorName

    -- Find the actual door object near the room entry coord.
    local doorObj = GetClosestObjectOfType(
        entry.x + 0.0, entry.y + 0.0, entry.z + 0.0,
        3.0, hash, false, false, false
    )
    if doorObj == 0 then return end  -- door not in scope yet

    local coords = GetEntityCoords(doorObj)
    local doorKey = joaat(('nex_hotel_door_%d_%d_%s'):format(hotelId, roomId, tostring(doorName)))

    if not addedDoors[doorKey] then
        AddDoorToSystem(doorKey, hash, coords.x, coords.y, coords.z, false, false, false)
        addedDoors[doorKey] = true
    end
    -- 1 = locked
    DoorSystemSetDoorState(doorKey, 1, false, false)
end

CreateThread(function()
    while true do
        local hotels = _G.__nex_hotels_snapshot or {}
        local pcoords = GetEntityCoords(PlayerPedId())

        for _, hotel in ipairs(hotels) do
            for _, room in ipairs(hotel.rooms) do
                if room.entry and room.door_object then
                    -- Cheap distance gate so we don't iterate every room every tick
                    local dx = pcoords.x - room.entry.x
                    local dy = pcoords.y - room.entry.y
                    if (dx * dx + dy * dy) < (60.0 * 60.0) then
                        local doors = type(room.door_object) == 'table' and room.door_object or { room.door_object }
                        for _, name in ipairs(doors) do
                            ensureDoorLocked(hotel.id, room.id, name, room.entry)
                        end
                    end
                end
            end
        end

        Wait(3000)
    end
end)

AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    for k in pairs(addedDoors) do RemoveDoorFromSystem(k) end
    addedDoors = {}
end)
