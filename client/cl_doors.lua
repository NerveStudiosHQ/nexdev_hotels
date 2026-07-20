-- ═══════════════════════════════════════════════════════════
-- HOTEL ROOM DOOR LOCKING (server-driven)
-- The server is the source of truth for lock state. This client
-- finds nearby room doors, registers them with the GTA door system,
-- and applies the latest server state. Default: locked.
--
-- Door identifier formats supported (per entry in `room.door_object`):
--   - "model_name"                → joaat'd, located by GetClosestObjectOfType near room.entry
--   - 12345 (number / hash)        → same as above, no joaat
--   - { hash=N, x=, y=, z= }       → preferred — uses exact stored coords (handles
--                                    double-doors that share a model and would
--                                    otherwise pick the same closest object)
-- ═══════════════════════════════════════════════════════════

-- [doorKey] = { hash, x, y, z, lastState }
local addedDoors = {}

-- Normalize a `room.door_object` (which may be nil, a string, a number, a single
-- positioned-door object, or an array of any of those) into a clean array of
-- door references. Empty tables and bad shapes resolve to {} so the iterating
-- caller never hits malformed entries.
local function asDoorArray(v)
    if v == nil then return {} end
    if type(v) ~= 'table' then return { v } end       -- single string / number
    if next(v) == nil then return {} end              -- empty {} or []
    if v[1] ~= nil then return v end                  -- already an array
    return { v }                                       -- single positioned object
end

local function applyState(doorKey, lockedBool)
    local target = lockedBool and 1 or 0
    local entry  = addedDoors[doorKey]
    if not entry then return end
    if entry.lastState == target then return end
    DoorSystemSetDoorState(doorKey, target, false, false)
    entry.lastState = target
end

local function registerDoorAt(doorKey, hash, x, y, z)
    if not addedDoors[doorKey] then
        AddDoorToSystem(doorKey, hash, x + 0.0, y + 0.0, z + 0.0, false, false, false)
        addedDoors[doorKey] = { hash = hash, x = x, y = y, z = z, lastState = -1 }
    end
end

local function applyServerLockState(doorKey, hotelId, roomId)
    local locks = _G.__nexdev_hotels_doorLocks or {}
    local roomLocks = locks[hotelId] or {}
    local locked = roomLocks[roomId]
    if locked == nil then locked = true end  -- absent = locked-by-default
    applyState(doorKey, locked)
end

local function ensureDoor(hotelId, roomId, doorRef, entry)
    if not doorRef then return end

    local hash, x, y, z, doorKey

    if type(doorRef) == 'table' and doorRef.x and doorRef.y and doorRef.z then
        -- New format: exact coords stored. No proximity search needed → reliable
        -- even with double-doors that share a model hash.
        hash = doorRef.hash or doorRef.model
        if type(hash) == 'string' then hash = joaat(hash) end
        if type(hash) ~= 'number' then return end
        x, y, z = doorRef.x, doorRef.y, doorRef.z
        -- Coord-based key so two doors of the same model get distinct entries
        doorKey = joaat(('nexdev_hotel_door_%d_%d_%d_%d_%d'):format(
            hotelId, roomId,
            math.floor(x * 100), math.floor(y * 100), math.floor(z * 100)
        ))
    elseif type(doorRef) == 'string' or type(doorRef) == 'number' then
        -- Legacy: model only. Find by closest near room.entry.
        if not entry then return end
        hash = type(doorRef) == 'string' and joaat(doorRef) or doorRef
        if type(hash) ~= 'number' then return end
        local doorObj = GetClosestObjectOfType(
            entry.x + 0.0, entry.y + 0.0, entry.z + 0.0,
            3.0, hash, false, false, false
        )
        if doorObj == 0 then return end  -- not in scope yet
        local coords = GetEntityCoords(doorObj)
        x, y, z = coords.x, coords.y, coords.z
        doorKey = joaat(('nexdev_hotel_door_%d_%d_%s'):format(hotelId, roomId, tostring(doorRef)))
    else
        -- Anything else (empty table, malformed object, nested arrays, etc.) → skip
        return
    end

    if not (hash and x and y and z) then return end
    registerDoorAt(doorKey, hash, x, y, z)
    applyServerLockState(doorKey, hotelId, roomId)
end

CreateThread(function()
    while true do
        local hotels = _G.__nexdev_hotels_snapshot or {}
        local pcoords = GetEntityCoords(PlayerPedId())

        for _, hotel in ipairs(hotels) do
            for _, room in ipairs(hotel.rooms) do
                if room.entry and room.door_object then
                    local dx = pcoords.x - room.entry.x
                    local dy = pcoords.y - room.entry.y
                    if (dx * dx + dy * dy) < (60.0 * 60.0) then
                        for _, ref in ipairs(asDoorArray(room.door_object)) do
                            ensureDoor(hotel.id, room.id, ref, room.entry)
                        end
                    end
                end
            end
        end

        Wait(2500)
    end
end)

-- Server pushed a lock-state change → re-apply to every door we already know about.
AddEventHandler('nexdev_hotels:client:doorLocksChanged', function()
    local hotels = _G.__nexdev_hotels_snapshot or {}
    for _, hotel in ipairs(hotels) do
        for _, room in ipairs(hotel.rooms) do
            if room.entry and room.door_object then
                for _, ref in ipairs(asDoorArray(room.door_object)) do
                    -- Compute the same doorKey used at register time
                    local doorKey
                    if type(ref) == 'table' and ref.x and ref.y and ref.z then
                        doorKey = joaat(('nexdev_hotel_door_%d_%d_%d_%d_%d'):format(
                            hotel.id, room.id,
                            math.floor(ref.x * 100), math.floor(ref.y * 100), math.floor(ref.z * 100)
                        ))
                    elseif type(ref) == 'string' or type(ref) == 'number' then
                        doorKey = joaat(('nexdev_hotel_door_%d_%d_%s'):format(hotel.id, room.id, tostring(ref)))
                    end
                    if doorKey and addedDoors[doorKey] then
                        applyServerLockState(doorKey, hotel.id, room.id)
                    end
                end
            end
        end
    end
end)

AddEventHandler('onResourceStop', function(resource)
    if resource ~= GetCurrentResourceName() then return end
    for k in pairs(addedDoors) do RemoveDoorFromSystem(k) end
    addedDoors = {}
end)
