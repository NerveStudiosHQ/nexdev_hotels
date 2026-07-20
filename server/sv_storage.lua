-- ═══════════════════════════════════════════════════════════
-- HOTEL PERSISTENT STORAGE (oxmysql)
-- Loads hotels + rooms into an in-memory cache for fast reads.
-- ═══════════════════════════════════════════════════════════

local hotels = {}  -- [hotelId] = hotel struct (rooms keyed by id)

local function v3(x, y, z)
    if x == nil or y == nil or z == nil then return nil end
    return { x = x, y = y, z = z }
end

local function v4(x, y, z, h)
    if x == nil or y == nil or z == nil then return nil end
    return { x = x, y = y, z = z, heading = h or 0.0 }
end

local function decodeJson(s)
    if not s or s == '' then return nil end
    local ok, v = pcall(json.decode, s)
    return ok and v or nil
end

local function rowToHotel(row)
    return {
        id = row.id,
        name = row.name,
        description = row.description,
        image = row.image,
        room_description = row.room_description,
        room_image = row.room_image,
        blip = decodeJson(row.blip),
        ped  = decodeJson(row.ped),
        retail_price = row.retail_price or 0,
        interior_type = row.interior_type,
        interior_loading = decodeJson(row.interior_loading),
        owner_identifier = row.owner_identifier,
        owner_name       = row.owner_name,
        job_name         = row.job_name,
        purchased_at     = row.purchased_at,
        entrance = v4(row.entrance_x, row.entrance_y, row.entrance_z, row.entrance_h),
        exit     = v4(row.exit_x,     row.exit_y,     row.exit_z,     row.exit_h),
        rooms = {},
        elevators = {},
    }
end

local function rowToElevator(row)
    return { id = row.id, hotel_id = row.hotel_id, name = row.name, stops = {} }
end

local function rowToStop(row)
    return {
        id = row.id, elevator_id = row.elevator_id,
        label = row.label, sort_order = row.sort_order or 0,
        coords = v4(row.x, row.y, row.z, row.h),
    }
end

local function rowToRoom(row)
    return {
        id = row.id,
        hotel_id = row.hotel_id,
        floor_number = row.floor_number or 1,
        room_number  = row.room_number  or 1,
        label = row.label,
        price = row.price or 0,
        unlock_price = row.unlock_price or 0,
        range = row.range or 12,
        door_object = decodeJson(row.door_object),
        entry    = v4(row.entry_x,    row.entry_y,    row.entry_z,    row.entry_h),
        interior = v4(row.interior_x, row.interior_y, row.interior_z, row.interior_h),
        storage  = v3(row.storage_x,  row.storage_y,  row.storage_z),
        clothing = v3(row.clothing_x, row.clothing_y, row.clothing_z),
        safe     = v3(row.safe_x,     row.safe_y,     row.safe_z),
        minibar  = v3(row.minibar_x,  row.minibar_y,  row.minibar_z),
    }
end

function LoadHotels()
    -- If the schema check couldn't bring the tables up to spec, don't run the
    -- queries below — they'd just throw "table doesn't exist" / "unknown column"
    -- and spam the console. Boot continues with an empty cache; the admin can
    -- fix the DB and run /hotelschemacheck (or restart) to load.
    if not SchemaReady then
        print('[nexdev_hotels] Skipping hotel load — schema is not ready. Fix the DB, then run /hotelschemacheck or restart the resource.')
        hotels = {}
        return
    end

    -- One-shot backfill: any hotel whose exit_* is (0,0,0) gets its entrance
    -- coords mirrored over, so /checkout doesn't drop the player into the ocean.
    MySQL.update.await([[
        UPDATE nexdev_hotels
        SET exit_x = entrance_x, exit_y = entrance_y, exit_z = entrance_z, exit_h = entrance_h
        WHERE exit_x = 0 AND exit_y = 0 AND exit_z = 0
    ]])

    hotels = {}
    local hotelRows = MySQL.query.await('SELECT * FROM nexdev_hotels')
    for _, row in ipairs(hotelRows or {}) do
        hotels[row.id] = rowToHotel(row)
    end
    local roomRows = MySQL.query.await('SELECT * FROM nexdev_hotel_rooms ORDER BY hotel_id, floor_number, room_number')
    for _, row in ipairs(roomRows or {}) do
        local hotel = hotels[row.hotel_id]
        if hotel then hotel.rooms[row.id] = rowToRoom(row) end
    end

    local elevById = {}
    local elevRows = MySQL.query.await('SELECT * FROM nexdev_hotel_elevators')
    for _, row in ipairs(elevRows or {}) do
        local hotel = hotels[row.hotel_id]
        if hotel then
            local e = rowToElevator(row)
            hotel.elevators[row.id] = e
            elevById[row.id] = e
        end
    end
    local stopRows = MySQL.query.await('SELECT * FROM nexdev_hotel_elevator_stops ORDER BY elevator_id, sort_order, id')
    for _, row in ipairs(stopRows or {}) do
        local e = elevById[row.elevator_id]
        if e then e.stops[row.id] = rowToStop(row) end
    end

    local hCount, rCount, eCount = 0, 0, 0
    for _, h in pairs(hotels) do
        hCount = hCount + 1
        for _ in pairs(h.rooms) do rCount = rCount + 1 end
        for _ in pairs(h.elevators) do eCount = eCount + 1 end
    end
    print(('[nexdev_hotels] Loaded %d hotel(s) / %d room(s) / %d elevator(s) from database.'):format(hCount, rCount, eCount))
end

function GetHotels() return hotels end
function GetHotel(id) return hotels[tonumber(id)] end
function GetRoom(hotelId, roomId)
    local hotel = hotels[tonumber(hotelId)]
    return hotel and hotel.rooms[tonumber(roomId)] or nil
end

function GetHotelByName(name)
    for _, h in pairs(hotels) do if h.name == name then return h end end
end

function SnapshotForClient()
    local list = {}
    for _, h in pairs(hotels) do
        local rooms = {}
        for _, r in pairs(h.rooms) do
            rooms[#rooms + 1] = {
                id = r.id, label = r.label,
                floor_number = r.floor_number, room_number = r.room_number,
                price = r.price, unlock_price = r.unlock_price,
                range = r.range, door_object = r.door_object,
                entry = r.entry, interior = r.interior,
                storage = r.storage, clothing = r.clothing,
                safe = r.safe, minibar = r.minibar,
            }
        end
        table.sort(rooms, function(a, b)
            if a.floor_number == b.floor_number then return a.room_number < b.room_number end
            return a.floor_number < b.floor_number
        end)

        local elevators = {}
        for _, e in pairs(h.elevators or {}) do
            local stops = {}
            for _, s in pairs(e.stops) do
                stops[#stops + 1] = { id = s.id, label = s.label, sort_order = s.sort_order, coords = s.coords }
            end
            table.sort(stops, function(a, b) return (a.sort_order or 0) < (b.sort_order or 0) end)
            elevators[#elevators + 1] = { id = e.id, name = e.name, stops = stops }
        end
        table.sort(elevators, function(a, b) return a.id < b.id end)

        list[#list + 1] = {
            id = h.id, name = h.name,
            description = h.description, image = h.image,
            room_description = h.room_description, room_image = h.room_image,
            blip = h.blip, ped = h.ped,
            retail_price = h.retail_price,
            interior_type = h.interior_type,
            interior_loading = h.interior_loading,
            owner_identifier = h.owner_identifier,
            owner_name       = h.owner_name,
            job_name         = h.job_name,
            purchased_at     = h.purchased_at,
            entrance = h.entrance, exit = h.exit,
            rooms = rooms,
            elevators = elevators,
        }
    end
    table.sort(list, function(a, b) return a.id < b.id end)
    return list
end

-- ─── Hotel CRUD ─────────────────────────────────────────────

function CreateHotel(d)
    local id = MySQL.insert.await([[
        INSERT INTO nexdev_hotels (
            name, description, image, room_description, room_image, blip,
            entrance_x, entrance_y, entrance_z, entrance_h,
            exit_x, exit_y, exit_z, exit_h,
            retail_price, ped, interior_type, interior_loading
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ]], {
        d.name, d.description, d.image, d.room_description, d.room_image,
        d.blip and json.encode(d.blip) or nil,
        d.entrance.x, d.entrance.y, d.entrance.z, d.entrance.heading or 0.0,
        d.exit.x,     d.exit.y,     d.exit.z,     d.exit.heading     or 0.0,
        d.retail_price or 0,
        d.ped and json.encode(d.ped) or nil,
        d.interior_type,
        d.interior_loading and json.encode(d.interior_loading) or nil,
    })
    if id then
        local row = MySQL.single.await('SELECT * FROM nexdev_hotels WHERE id = ?', { id })
        if row then hotels[id] = rowToHotel(row) end
    end
    return id
end

--- Updates a hotel using a partial patch. Only fields present in `d` are touched.
--- For nullable string fields (description/image/etc.), pass an empty string to clear.
--- For blip/ped, pass `false` to clear. Pass an object to set/replace.
--- For coords (entrance/exit), pass a vec table to overwrite.
function UpdateHotel(id, d)
    id = tonumber(id); local h = hotels[id]; if not h then return false end

    local sets, params = {}, {}
    local function add(sql, value)
        sets[#sets + 1] = sql
        params[#params + 1] = value
    end

    -- Plain string / number fields: explicit empty-string => NULL
    local function strField(key, col)
        if d[key] == nil then return end
        local v = d[key]
        if type(v) == 'string' and v == '' then v = nil end
        add(col .. ' = ?', v)
    end

    if d.name and d.name ~= '' then add('name = ?', d.name) end
    strField('description',      'description')
    strField('image',            'image')
    strField('room_description', 'room_description')
    strField('room_image',       'room_image')
    strField('interior_type',    'interior_type')

    if d.retail_price ~= nil then
        add('retail_price = ?', tonumber(d.retail_price) or 0)
    end

    -- Blip: false=clear, table=set, omitted=leave alone
    if d.blip ~= nil then
        if d.blip == false then
            add('blip = ?', nil)
        elseif type(d.blip) == 'table' then
            add('blip = ?', json.encode(d.blip))
        end
    end

    -- Ped: same semantics
    if d.ped ~= nil then
        if d.ped == false then
            add('ped = ?', nil)
        elseif type(d.ped) == 'table' then
            add('ped = ?', json.encode(d.ped))
        end
    end

    -- Interior loading (IPL config blob): false=clear, table=set
    if d.interior_loading ~= nil then
        if d.interior_loading == false then
            add('interior_loading = ?', nil)
        elseif type(d.interior_loading) == 'table' then
            add('interior_loading = ?', json.encode(d.interior_loading))
        end
    end

    -- Coords: pass full vec to overwrite
    if d.entrance then
        sets[#sets + 1] = 'entrance_x = ?'; params[#params + 1] = d.entrance.x
        sets[#sets + 1] = 'entrance_y = ?'; params[#params + 1] = d.entrance.y
        sets[#sets + 1] = 'entrance_z = ?'; params[#params + 1] = d.entrance.z
        sets[#sets + 1] = 'entrance_h = ?'; params[#params + 1] = d.entrance.heading or 0.0
    end
    if d.exit then
        sets[#sets + 1] = 'exit_x = ?'; params[#params + 1] = d.exit.x
        sets[#sets + 1] = 'exit_y = ?'; params[#params + 1] = d.exit.y
        sets[#sets + 1] = 'exit_z = ?'; params[#params + 1] = d.exit.z
        sets[#sets + 1] = 'exit_h = ?'; params[#params + 1] = d.exit.heading or 0.0
    end

    if #sets == 0 then return true end  -- nothing to do

    table.insert(params, id)
    MySQL.update.await(
        ('UPDATE nexdev_hotels SET %s WHERE id = ?'):format(table.concat(sets, ', ')),
        params
    )

    -- Refresh from DB to mirror canonical state, preserve rooms/elevators sub-tables
    local row = MySQL.single.await('SELECT * FROM nexdev_hotels WHERE id = ?', { id })
    if row then
        local rooms, elevators = h.rooms, h.elevators
        hotels[id] = rowToHotel(row)
        hotels[id].rooms = rooms
        hotels[id].elevators = elevators
    end
    return true
end

function DeleteHotel(id)
    id = tonumber(id); if not hotels[id] then return false end
    MySQL.update.await('DELETE FROM nexdev_hotels WHERE id = ?', { id })
    hotels[id] = nil
    return true
end

-- ─── Room CRUD ──────────────────────────────────────────────

function CreateRoom(hotelId, d)
    hotelId = tonumber(hotelId)
    local h = hotels[hotelId]; if not h then return nil end
    local entry = d.entry or d.door  -- back-compat with the old admin UI
    if not entry then return nil end

    local id = MySQL.insert.await([[
        INSERT INTO nexdev_hotel_rooms (
            hotel_id, floor_number, room_number, label, price, unlock_price,
            entry_x, entry_y, entry_z, entry_h,
            interior_x, interior_y, interior_z, interior_h,
            `range`, door_object,
            storage_x,  storage_y,  storage_z,
            clothing_x, clothing_y, clothing_z,
            safe_x,     safe_y,     safe_z,
            minibar_x,  minibar_y,  minibar_z
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ]], {
        hotelId, d.floor_number or 1, d.room_number or 1,
        d.label, d.price or 0, d.unlock_price or 0,
        entry.x, entry.y, entry.z, entry.heading or 0.0,
        d.interior and d.interior.x or nil, d.interior and d.interior.y or nil,
        d.interior and d.interior.z or nil, d.interior and d.interior.heading or 0.0,
        d.range or 12,
        d.door_object and json.encode(d.door_object) or nil,
        d.storage  and d.storage.x  or nil, d.storage  and d.storage.y  or nil, d.storage  and d.storage.z  or nil,
        d.clothing and d.clothing.x or nil, d.clothing and d.clothing.y or nil, d.clothing and d.clothing.z or nil,
        d.safe     and d.safe.x     or nil, d.safe     and d.safe.y     or nil, d.safe     and d.safe.z     or nil,
        d.minibar  and d.minibar.x  or nil, d.minibar  and d.minibar.y  or nil, d.minibar  and d.minibar.z  or nil,
    })
    if id then
        local row = MySQL.single.await('SELECT * FROM nexdev_hotel_rooms WHERE id = ?', { id })
        if row then h.rooms[id] = rowToRoom(row) end
    end
    return id
end

function UpdateRoom(hotelId, roomId, d)
    hotelId, roomId = tonumber(hotelId), tonumber(roomId)
    local h = hotels[hotelId]; if not h then return false end
    local r = h.rooms[roomId]; if not r then return false end

    local entry    = d.entry    or d.door or r.entry
    local interior = d.interior or r.interior or { x = nil, y = nil, z = nil, heading = nil }
    local storage  = d.storage  or r.storage  or { x = nil, y = nil, z = nil }
    local clothing = d.clothing or r.clothing or { x = nil, y = nil, z = nil }
    local safe     = d.safe     or r.safe     or { x = nil, y = nil, z = nil }
    local minibar  = d.minibar  or r.minibar  or { x = nil, y = nil, z = nil }

    -- Auto-derive `entry` from the first positioned door whenever the door list
    -- is being updated. The entry coord drives the per-renter GPS blip + cone
    -- marker, so this keeps the in-world indicator pointing at the actual door
    -- without forcing the admin to set it as a separate field.
    if d.door_object and type(d.door_object) == 'table' then
        local first
        if d.door_object[1] ~= nil then
            first = d.door_object[1]
        elseif d.door_object.x and d.door_object.y and d.door_object.z then
            first = d.door_object
        end
        if type(first) == 'table' and first.x and first.y and first.z then
            entry = {
                x = first.x, y = first.y, z = first.z,
                heading = entry.heading or 0.0,
            }
        end
    end

    MySQL.update.await([[
        UPDATE nexdev_hotel_rooms SET
            label = COALESCE(?, label),
            price = COALESCE(?, price),
            unlock_price = COALESCE(?, unlock_price),
            floor_number = COALESCE(?, floor_number),
            room_number  = COALESCE(?, room_number),
            `range`      = COALESCE(?, `range`),
            door_object  = COALESCE(?, door_object),
            entry_x = ?, entry_y = ?, entry_z = ?, entry_h = ?,
            interior_x = ?, interior_y = ?, interior_z = ?, interior_h = ?,
            storage_x = ?,  storage_y = ?,  storage_z = ?,
            clothing_x = ?, clothing_y = ?, clothing_z = ?,
            safe_x = ?,     safe_y = ?,     safe_z = ?,
            minibar_x = ?,  minibar_y = ?,  minibar_z = ?
        WHERE id = ? AND hotel_id = ?
    ]], {
        d.label, d.price, d.unlock_price,
        d.floor_number, d.room_number, d.range,
        d.door_object and json.encode(d.door_object) or nil,
        entry.x,    entry.y,    entry.z,    entry.heading or 0.0,
        interior.x, interior.y, interior.z, interior.heading or 0.0,
        storage.x,  storage.y,  storage.z,
        clothing.x, clothing.y, clothing.z,
        safe.x,     safe.y,     safe.z,
        minibar.x,  minibar.y,  minibar.z,
        roomId, hotelId,
    })

    local row = MySQL.single.await('SELECT * FROM nexdev_hotel_rooms WHERE id = ?', { roomId })
    if row then h.rooms[roomId] = rowToRoom(row) end
    return true
end

function DeleteRoom(hotelId, roomId)
    hotelId, roomId = tonumber(hotelId), tonumber(roomId)
    local h = hotels[hotelId]; if not h then return false end
    if not h.rooms[roomId] then return false end
    MySQL.update.await('DELETE FROM nexdev_hotel_rooms WHERE id = ? AND hotel_id = ?', { roomId, hotelId })
    h.rooms[roomId] = nil
    return true
end

-- ─── Elevator CRUD ──────────────────────────────────────────

function CreateElevator(hotelId, name)
    hotelId = tonumber(hotelId)
    local h = hotels[hotelId]; if not h then return nil end
    local id = MySQL.insert.await(
        'INSERT INTO nexdev_hotel_elevators (hotel_id, name) VALUES (?, ?)',
        { hotelId, name or 'Elevator' }
    )
    if id then h.elevators[id] = { id = id, hotel_id = hotelId, name = name or 'Elevator', stops = {} } end
    return id
end

function UpdateElevator(hotelId, elevId, name)
    hotelId, elevId = tonumber(hotelId), tonumber(elevId)
    local h = hotels[hotelId]; if not h then return false end
    local e = h.elevators[elevId]; if not e then return false end
    MySQL.update.await(
        'UPDATE nexdev_hotel_elevators SET name = ? WHERE id = ? AND hotel_id = ?',
        { name, elevId, hotelId }
    )
    e.name = name
    return true
end

function DeleteElevator(hotelId, elevId)
    hotelId, elevId = tonumber(hotelId), tonumber(elevId)
    local h = hotels[hotelId]; if not h then return false end
    if not h.elevators[elevId] then return false end
    MySQL.update.await('DELETE FROM nexdev_hotel_elevators WHERE id = ? AND hotel_id = ?', { elevId, hotelId })
    h.elevators[elevId] = nil
    return true
end

function CreateStop(hotelId, elevId, data)
    hotelId, elevId = tonumber(hotelId), tonumber(elevId)
    local h = hotels[hotelId]; if not h then return nil end
    local e = h.elevators[elevId]; if not e then return nil end
    if not data or not data.coords then return nil end
    local sort = data.sort_order or 0
    if sort == 0 then
        for _, s in pairs(e.stops) do if (s.sort_order or 0) >= sort then sort = (s.sort_order or 0) + 10 end end
        if sort == 0 then sort = 10 end
    end
    local id = MySQL.insert.await([[
        INSERT INTO nexdev_hotel_elevator_stops (elevator_id, label, sort_order, x, y, z, h)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    ]], {
        elevId, data.label or 'Floor',
        sort,
        data.coords.x, data.coords.y, data.coords.z, data.coords.heading or 0.0,
    })
    if id then
        e.stops[id] = {
            id = id, elevator_id = elevId,
            label = data.label or 'Floor', sort_order = sort,
            coords = { x = data.coords.x, y = data.coords.y, z = data.coords.z, heading = data.coords.heading or 0.0 },
        }
    end
    return id
end

function UpdateStop(hotelId, elevId, stopId, data)
    hotelId, elevId, stopId = tonumber(hotelId), tonumber(elevId), tonumber(stopId)
    local h = hotels[hotelId]; if not h then return false end
    local e = h.elevators[elevId]; if not e then return false end
    local s = e.stops[stopId]; if not s then return false end
    local coords = data.coords or s.coords
    MySQL.update.await([[
        UPDATE nexdev_hotel_elevator_stops SET
            label = COALESCE(?, label), sort_order = COALESCE(?, sort_order),
            x = ?, y = ?, z = ?, h = ?
        WHERE id = ? AND elevator_id = ?
    ]], {
        data.label, data.sort_order,
        coords.x, coords.y, coords.z, coords.heading or 0.0,
        stopId, elevId,
    })
    if data.label then s.label = data.label end
    if data.sort_order then s.sort_order = data.sort_order end
    s.coords = { x = coords.x, y = coords.y, z = coords.z, heading = coords.heading or 0.0 }
    return true
end

function DeleteStop(hotelId, elevId, stopId)
    hotelId, elevId, stopId = tonumber(hotelId), tonumber(elevId), tonumber(stopId)
    local h = hotels[hotelId]; if not h then return false end
    local e = h.elevators[elevId]; if not e then return false end
    if not e.stops[stopId] then return false end
    MySQL.update.await('DELETE FROM nexdev_hotel_elevator_stops WHERE id = ? AND elevator_id = ?', { stopId, elevId })
    e.stops[stopId] = nil
    return true
end

-- ─── Ownership CRUD ─────────────────────────────────────────

--- Assign `identifier` (+ display name) as the owner of `hotelId`. Job-locks
--- the hotel to `jobName` (must be a real job in the framework — caller is
--- expected to have validated via BridgeServer.JobExists). Pass `purchasedAt`
--- as a UNIX timestamp; nil = NOW().
function SetHotelOwner(hotelId, identifier, name, jobName, purchasedAt)
    hotelId = tonumber(hotelId)
    local h = hotels[hotelId]; if not h then return false end

    if purchasedAt then
        MySQL.update.await([[
            UPDATE nexdev_hotels SET owner_identifier = ?, owner_name = ?, job_name = ?,
                purchased_at = FROM_UNIXTIME(?) WHERE id = ?
        ]], { identifier, name, jobName, purchasedAt, hotelId })
    else
        MySQL.update.await([[
            UPDATE nexdev_hotels SET owner_identifier = ?, owner_name = ?, job_name = ?,
                purchased_at = NOW() WHERE id = ?
        ]], { identifier, name, jobName, hotelId })
    end

    h.owner_identifier = identifier
    h.owner_name       = name
    h.job_name         = jobName
    -- Mirror DB roundtrip for purchased_at so the cache matches what clients see
    local row = MySQL.single.await('SELECT purchased_at FROM nexdev_hotels WHERE id = ?', { hotelId })
    if row then h.purchased_at = row.purchased_at end
    return true
end

--- Remove ownership and the job-lock from a hotel. Used by admin override
--- and by the eventual "sell hotel" flow.
function ClearHotelOwner(hotelId)
    hotelId = tonumber(hotelId)
    local h = hotels[hotelId]; if not h then return false end
    MySQL.update.await([[
        UPDATE nexdev_hotels SET owner_identifier = NULL, owner_name = NULL,
            job_name = NULL, purchased_at = NULL WHERE id = ?
    ]], { hotelId })
    h.owner_identifier = nil
    h.owner_name       = nil
    h.job_name         = nil
    h.purchased_at     = nil
    return true
end

--- Change the job-lock without changing ownership. Pass nil/'' to clear.
--- Useful when the admin sets up a job_name BEFORE a hotel goes on sale, so
--- the buy flow knows which job to assign.
function SetHotelJob(hotelId, jobName)
    hotelId = tonumber(hotelId)
    local h = hotels[hotelId]; if not h then return false end
    if jobName == '' then jobName = nil end
    MySQL.update.await('UPDATE nexdev_hotels SET job_name = ? WHERE id = ?', { jobName, hotelId })
    h.job_name = jobName
    return true
end

-- Boot
-- Wraps every step in pcall so a failure in one phase doesn't strand the script
-- in a half-initialised state. We ALWAYS reach the storageReady event, even if
-- something blew up — sv_main's handler then sets ServerReady = true so queued
-- clients get drained and the system is usable.
CreateThread(function()
    print('[nexdev_hotels] Boot: installing schema…')
    local ok, err = pcall(InstallSchema)
    if not ok then print(('[nexdev_hotels][boot] InstallSchema crashed: %s'):format(tostring(err))) end
    if not SchemaReady then
        print('[nexdev_hotels] Boot: schema not ready, continuing anyway with an empty cache.')
    end

    print('[nexdev_hotels] Boot: loading hotels from DB…')
    ok, err = pcall(LoadHotels)
    if not ok then print(('[nexdev_hotels][boot] LoadHotels crashed: %s'):format(tostring(err))) end

    if next(hotels) == nil then
        print('[nexdev_hotels] Boot: DB is empty.')
        print('[nexdev_hotels]   - To seed bundled MLOs/IPLs: run a file from the imports/ folder against your DB, OR')
        print('[nexdev_hotels]   - Use /hoteladmin in-game to create hotels manually.')
    end

    print('[nexdev_hotels] Boot: firing storageReady…')
    TriggerEvent('nexdev_hotels:server:storageReady')
    TriggerClientEvent('nexdev_hotels:client:sync', -1, SnapshotForClient())
    print('[nexdev_hotels] Boot: complete. Initial sync broadcast.')
end)
