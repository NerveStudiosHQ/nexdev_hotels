-- ═══════════════════════════════════════════════════════════
-- RIP-HOTELS IMPORTER
-- /hotelimport — reads RiP-hotels/config.lua via a sandboxed
-- load() and bulk-inserts every hotel + room into the DB.
-- Idempotent: hotels are matched by name; existing entries are skipped.
-- ═══════════════════════════════════════════════════════════

local DEFAULT_HOTEL_NAMES = {
    [1] = 'Opium Nights Hotel',
    [2] = 'Richards Cortez Motel',
    [3] = 'V Hotel',
}

local function parseRipConfig()
    local source = LoadResourceFile('RiP-hotels', 'config.lua')
    if not source or source == '' then
        return nil, 'RiP-hotels/config.lua not found (is the resource present in resources/?)'
    end

    local env = setmetatable({
        vector3 = function(x, y, z) return { x = x, y = y, z = z } end,
        vector4 = function(x, y, z, h) return { x = x, y = y, z = z, heading = h or 0.0 } end,
    }, { __index = _G })

    local fn, loadErr = load(source, '@RiP-hotels/config.lua', 't', env)
    if not fn then return nil, ('Lua parse error: %s'):format(loadErr) end

    local ok, runErr = pcall(fn)
    if not ok then return nil, ('Lua execute error: %s'):format(runErr) end

    if not env.RiP or type(env.RiP.Hotels) ~= 'table' then
        return nil, 'Parsed config does not contain RiP.Hotels'
    end
    return env.RiP, nil
end

local function v3from(t)
    if type(t) ~= 'table' then return nil end
    return { x = t.x, y = t.y, z = t.z }
end

local function v4from(t)
    if type(t) ~= 'table' then return nil end
    return { x = t.x, y = t.y, z = t.z, heading = t.heading or t.h or 0.0 }
end

local function buildHotelPayload(ripId, ripHotel, ripExit)
    local name = (ripHotel.Blip and ripHotel.Blip.Name)
        or DEFAULT_HOTEL_NAMES[ripId]
        or ('RiP Hotel #' .. tostring(ripId))

    local entrance = v4from(ripHotel.Menu) or { x = 0, y = 0, z = 0, heading = 0 }
    local exit_    = v4from(ripExit) or entrance
    -- RiP.Exit defaults to vector3(0,0,0) — fall back to the entrance so
    -- checking out doesn't drop the player into the middle of the ocean.
    if exit_.x == 0 and exit_.y == 0 and exit_.z == 0 then
        exit_ = entrance
    end

    local blip
    if type(ripHotel.Blip) == 'table' then
        blip = {
            sprite = ripHotel.Blip.Type or 475,
            color  = ripHotel.Blip.Color or 13,
            scale  = ripHotel.Blip.Scale or 0.9,
            label  = ripHotel.Blip.Name  or name,
        }
    end

    local ped
    if type(ripHotel.Ped) == 'table' and ripHotel.Ped.Enable ~= false then
        local c = ripHotel.Ped.Coords
        if type(c) == 'table' then
            ped = {
                hash    = ripHotel.Ped.Hash,
                x = c.x, y = c.y, z = c.z,
                heading = c.heading or c.h or 0.0,
            }
        end
    end

    local interior_type, interior_loading
    if type(ripHotel.Interior) == 'table' then
        interior_type    = ripHotel.Interior.Type
        if ripHotel.Interior.Loading then
            interior_loading = ripHotel.Interior.Loading
        end
    end

    return {
        name = name,
        description      = ripHotel.Description,
        image            = ripHotel.Image,
        room_description = ripHotel.RoomDescription,
        room_image       = ripHotel.RoomImage,
        blip             = blip,
        ped              = ped,
        retail_price     = ripHotel.RetailPrice or 0,
        interior_type    = interior_type,
        interior_loading = interior_loading,
        entrance         = entrance,
        exit             = exit_,
    }
end

local function buildRoomPayload(floorIdx, roomIdx, ripRoom)
    local interior = ripRoom.Interior or {}
    local label = ('Floor %d / Room %d'):format(floorIdx, roomIdx)

    return {
        floor_number = floorIdx,
        room_number  = roomIdx,
        label        = label,
        price        = ripRoom.Price  or 0,
        unlock_price = ripRoom.Unlock or 0,
        entry        = v4from(ripRoom.Entery) or { x = 0, y = 0, z = 0, heading = 0 },
        interior     = v4from(interior.Entery),
        range        = interior.Range or 12,
        door_object  = interior.Door,
        storage      = v3from(interior.Storage),
        clothing     = v3from(interior.Clothing),
        minibar      = v3from(interior.Minibar),
        safe         = v3from(interior.Safe),
    }
end

--- Run the import. Returns (createdHotels, createdRooms, skippedHotels, errors).
function ImportFromRip()
    local rip, err = parseRipConfig()
    if not rip then return 0, 0, 0, { err } end

    local createdH, createdR, skippedH, errors = 0, 0, 0, {}

    for ripId, ripHotel in pairs(rip.Hotels or {}) do
        if type(ripHotel) == 'table' then
            local payload = buildHotelPayload(ripId, ripHotel, rip.Exit)
            local existing = GetHotelByName(payload.name)

            local hotelId
            if existing then
                skippedH = skippedH + 1
                hotelId = existing.id
                print(('[nex_hotels][import] Hotel "%s" already exists (id %d) — skipping hotel row, syncing rooms only.'):format(payload.name, hotelId))
            else
                hotelId = CreateHotel(payload)
                if hotelId then
                    createdH = createdH + 1
                    print(('[nex_hotels][import] Created hotel "%s" (id %d).'):format(payload.name, hotelId))
                else
                    errors[#errors + 1] = ('CreateHotel failed for "%s"'):format(payload.name)
                end
            end

            if hotelId and type(ripHotel.Rooms) == 'table' then
                local hotel = GetHotel(hotelId)
                local existingByFR = {}
                if hotel then
                    for _, r in pairs(hotel.rooms) do
                        existingByFR[('%d:%d'):format(r.floor_number, r.room_number)] = true
                    end
                end

                for floorIdx, floor in pairs(ripHotel.Rooms) do
                    if type(floor) == 'table' then
                        for roomIdx, ripRoom in pairs(floor) do
                            if type(ripRoom) == 'table' then
                                local key = ('%d:%d'):format(floorIdx, roomIdx)
                                if not existingByFR[key] then
                                    local roomPayload = buildRoomPayload(floorIdx, roomIdx, ripRoom)
                                    local newId = CreateRoom(hotelId, roomPayload)
                                    if newId then
                                        createdR = createdR + 1
                                    else
                                        errors[#errors + 1] = ('CreateRoom failed at hotel %d %s'):format(hotelId, key)
                                    end
                                end
                            end
                        end
                    end
                end
            end
        end
    end

    return createdH, createdR, skippedH, errors
end

local function adminAces()
    local list = {}
    for _, g in ipairs(Config.AdminGroups or {}) do
        list[#list + 1] = 'group.' .. g
    end
    return list
end

lib.addCommand('hotelimport', {
    help = 'Import all hotels + rooms from RiP-hotels/config.lua into the nex_hotels DB',
    restricted = adminAces(),
}, function(source)
    local createdH, createdR, skippedH, errors = ImportFromRip()

    local summary = ('[nex_hotels] Import done — hotels created: %d, rooms created: %d, hotels skipped (already present): %d, errors: %d'):format(
        createdH, createdR, skippedH, #errors
    )
    print(summary)
    for _, e in ipairs(errors) do print('[nex_hotels][import][err] ' .. e) end

    TriggerClientEvent('nex_hotels:client:notify', source, summary, #errors > 0 and 'warning' or 'success')
    TriggerClientEvent('nex_hotels:client:sync', -1, SnapshotForClient())
end)
