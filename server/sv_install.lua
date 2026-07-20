-- ═══════════════════════════════════════════════════════════
-- AUTO-INSTALLER + DB SCHEMA CHECK
--
-- Boot does three things, in order, all idempotent + safe to repeat:
--   1. install.sql    → CREATE TABLE IF NOT EXISTS (fresh installs)
--   2. migrations.sql → one-off transforms for upgrading old installs
--   3. VerifySchema() → the authoritative DB SCHEMA CHECK. Walks every
--      expected table / column / index, CREATES whatever is missing, and
--      prints a per-table health report.
--
-- The schema check (step 3) is self-contained — it does NOT depend on the
-- bundled .sql files being present or readable. Even if install.sql is gone
-- or fails, VerifySchema rebuilds the schema from the embedded definitions
-- below. That's what makes the resource self-healing: the tables are always
-- auto-injected on startup, and verified column-by-column afterwards.
-- ═══════════════════════════════════════════════════════════

SchemaReady = false

-- ─── Expected schema (single source of truth) ───────────────
-- Keep this in sync with imports/install.sql. Tables are ordered parent-first
-- so a from-scratch create satisfies foreign keys.
--
-- Per column, `def` is a SAFE `ADD COLUMN` definition: required columns carry
-- a DEFAULT so the ALTER succeeds even on a table that already has rows.
-- `keyCol = true` marks a primary-key / structural column we never try to add
-- via ALTER (it's always part of the CREATE) — we only verify its presence.
local SCHEMA = {
    {
        name = 'nexdev_hotels',
        create = [[
CREATE TABLE IF NOT EXISTS `nexdev_hotels` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(96) NOT NULL,
    `description` TEXT NULL,
    `image` VARCHAR(512) NULL,
    `room_description` TEXT NULL,
    `room_image` VARCHAR(512) NULL,
    `blip` JSON NULL,
    `entrance_x` FLOAT NOT NULL,
    `entrance_y` FLOAT NOT NULL,
    `entrance_z` FLOAT NOT NULL,
    `entrance_h` FLOAT NOT NULL DEFAULT 0,
    `exit_x` FLOAT NOT NULL,
    `exit_y` FLOAT NOT NULL,
    `exit_z` FLOAT NOT NULL,
    `exit_h` FLOAT NOT NULL DEFAULT 0,
    `retail_price` INT UNSIGNED NOT NULL DEFAULT 0,
    `ped` JSON NULL,
    `interior_type` VARCHAR(8) NULL,
    `interior_loading` JSON NULL,
    `owner_identifier` VARCHAR(96) NULL,
    `owner_name` VARCHAR(96) NULL,
    `job_name` VARCHAR(64) NULL,
    `purchased_at` DATETIME NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uniq_name` (`name`),
    KEY `idx_owner` (`owner_identifier`),
    KEY `idx_job` (`job_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]],
        columns = {
            { name = 'id',               def = 'INT UNSIGNED NOT NULL AUTO_INCREMENT', keyCol = true },
            { name = 'name',             def = "VARCHAR(96) NOT NULL DEFAULT ''" },
            { name = 'description',      def = 'TEXT NULL' },
            { name = 'image',            def = 'VARCHAR(512) NULL' },
            { name = 'room_description', def = 'TEXT NULL' },
            { name = 'room_image',       def = 'VARCHAR(512) NULL' },
            { name = 'blip',             def = 'JSON NULL' },
            { name = 'entrance_x',       def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'entrance_y',       def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'entrance_z',       def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'entrance_h',       def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'exit_x',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'exit_y',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'exit_z',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'exit_h',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'retail_price',     def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'ped',              def = 'JSON NULL' },
            { name = 'interior_type',    def = 'VARCHAR(8) NULL' },
            { name = 'interior_loading', def = 'JSON NULL' },
            { name = 'owner_identifier', def = 'VARCHAR(96) NULL' },
            { name = 'owner_name',       def = 'VARCHAR(96) NULL' },
            { name = 'job_name',         def = 'VARCHAR(64) NULL' },
            { name = 'purchased_at',     def = 'DATETIME NULL' },
        },
        indexes = {
            { name = 'uniq_name', cols = '`name`', unique = true },
            { name = 'idx_owner', cols = '`owner_identifier`' },
            { name = 'idx_job',   cols = '`job_name`' },
        },
    },
    {
        name = 'nexdev_hotel_rooms',
        create = [[
CREATE TABLE IF NOT EXISTS `nexdev_hotel_rooms` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `hotel_id` INT UNSIGNED NOT NULL,
    `floor_number` INT UNSIGNED NOT NULL DEFAULT 1,
    `room_number` INT UNSIGNED NOT NULL DEFAULT 1,
    `label` VARCHAR(64) NOT NULL,
    `price` INT UNSIGNED NOT NULL DEFAULT 0,
    `unlock_price` INT UNSIGNED NOT NULL DEFAULT 0,
    `entry_x` FLOAT NOT NULL,
    `entry_y` FLOAT NOT NULL,
    `entry_z` FLOAT NOT NULL,
    `entry_h` FLOAT NOT NULL DEFAULT 0,
    `interior_x` FLOAT NULL,
    `interior_y` FLOAT NULL,
    `interior_z` FLOAT NULL,
    `interior_h` FLOAT NULL DEFAULT 0,
    `range` INT UNSIGNED NOT NULL DEFAULT 12,
    `door_object` JSON NULL,
    `storage_x` FLOAT NULL,  `storage_y` FLOAT NULL,  `storage_z` FLOAT NULL,
    `clothing_x` FLOAT NULL, `clothing_y` FLOAT NULL, `clothing_z` FLOAT NULL,
    `safe_x` FLOAT NULL,     `safe_y` FLOAT NULL,     `safe_z` FLOAT NULL,
    `minibar_x` FLOAT NULL,  `minibar_y` FLOAT NULL,  `minibar_z` FLOAT NULL,
    PRIMARY KEY (`id`),
    UNIQUE KEY `uniq_room` (`hotel_id`, `floor_number`, `room_number`),
    CONSTRAINT `fk_hotel` FOREIGN KEY (`hotel_id`) REFERENCES `nexdev_hotels` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]],
        columns = {
            { name = 'id',           def = 'INT UNSIGNED NOT NULL AUTO_INCREMENT', keyCol = true },
            { name = 'hotel_id',     def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'floor_number', def = 'INT UNSIGNED NOT NULL DEFAULT 1' },
            { name = 'room_number',  def = 'INT UNSIGNED NOT NULL DEFAULT 1' },
            { name = 'label',        def = "VARCHAR(64) NOT NULL DEFAULT ''" },
            { name = 'price',        def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'unlock_price', def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'entry_x',      def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'entry_y',      def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'entry_z',      def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'entry_h',      def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'interior_x',   def = 'FLOAT NULL' },
            { name = 'interior_y',   def = 'FLOAT NULL' },
            { name = 'interior_z',   def = 'FLOAT NULL' },
            { name = 'interior_h',   def = 'FLOAT NULL DEFAULT 0' },
            { name = 'range',        def = 'INT UNSIGNED NOT NULL DEFAULT 12' },
            { name = 'door_object',  def = 'JSON NULL' },
            { name = 'storage_x',    def = 'FLOAT NULL' },
            { name = 'storage_y',    def = 'FLOAT NULL' },
            { name = 'storage_z',    def = 'FLOAT NULL' },
            { name = 'clothing_x',   def = 'FLOAT NULL' },
            { name = 'clothing_y',   def = 'FLOAT NULL' },
            { name = 'clothing_z',   def = 'FLOAT NULL' },
            { name = 'safe_x',       def = 'FLOAT NULL' },
            { name = 'safe_y',       def = 'FLOAT NULL' },
            { name = 'safe_z',       def = 'FLOAT NULL' },
            { name = 'minibar_x',    def = 'FLOAT NULL' },
            { name = 'minibar_y',    def = 'FLOAT NULL' },
            { name = 'minibar_z',    def = 'FLOAT NULL' },
        },
        indexes = {
            { name = 'uniq_room', cols = '`hotel_id`, `floor_number`, `room_number`', unique = true },
        },
    },
    {
        name = 'nexdev_hotel_elevators',
        create = [[
CREATE TABLE IF NOT EXISTS `nexdev_hotel_elevators` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `hotel_id` INT UNSIGNED NOT NULL,
    `name` VARCHAR(64) NOT NULL,
    PRIMARY KEY (`id`),
    KEY `fk_elev_hotel` (`hotel_id`),
    CONSTRAINT `fk_elev_hotel` FOREIGN KEY (`hotel_id`) REFERENCES `nexdev_hotels` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]],
        columns = {
            { name = 'id',       def = 'INT UNSIGNED NOT NULL AUTO_INCREMENT', keyCol = true },
            { name = 'hotel_id', def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'name',     def = "VARCHAR(64) NOT NULL DEFAULT 'Elevator'" },
        },
        indexes = {},
    },
    {
        name = 'nexdev_hotel_elevator_stops',
        create = [[
CREATE TABLE IF NOT EXISTS `nexdev_hotel_elevator_stops` (
    `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `elevator_id` INT UNSIGNED NOT NULL,
    `label` VARCHAR(64) NOT NULL,
    `sort_order` INT UNSIGNED NOT NULL DEFAULT 0,
    `x` FLOAT NOT NULL,
    `y` FLOAT NOT NULL,
    `z` FLOAT NOT NULL,
    `h` FLOAT NOT NULL DEFAULT 0,
    PRIMARY KEY (`id`),
    KEY `fk_stop_elev` (`elevator_id`),
    CONSTRAINT `fk_stop_elev` FOREIGN KEY (`elevator_id`) REFERENCES `nexdev_hotel_elevators` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]],
        columns = {
            { name = 'id',          def = 'INT UNSIGNED NOT NULL AUTO_INCREMENT', keyCol = true },
            { name = 'elevator_id', def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'label',       def = "VARCHAR(64) NOT NULL DEFAULT 'Floor'" },
            { name = 'sort_order',  def = 'INT UNSIGNED NOT NULL DEFAULT 0' },
            { name = 'x',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'y',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'z',           def = 'FLOAT NOT NULL DEFAULT 0' },
            { name = 'h',           def = 'FLOAT NOT NULL DEFAULT 0' },
        },
        indexes = {},
    },
    {
        name = 'nexdev_hotel_rentals',
        create = [[
CREATE TABLE IF NOT EXISTS `nexdev_hotel_rentals` (
    `hotel_id` INT UNSIGNED NOT NULL,
    `room_id` INT UNSIGNED NOT NULL,
    `owner_identifier` VARCHAR(96) NOT NULL,
    `rented_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `expires_at` DATETIME NULL,
    PRIMARY KEY (`hotel_id`, `room_id`),
    KEY `idx_owner_per_hotel` (`hotel_id`, `owner_identifier`),
    CONSTRAINT `fk_rent_hotel` FOREIGN KEY (`hotel_id`) REFERENCES `nexdev_hotels` (`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_rent_room`  FOREIGN KEY (`room_id`)  REFERENCES `nexdev_hotel_rooms` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]],
        columns = {
            { name = 'hotel_id',         def = 'INT UNSIGNED NOT NULL', keyCol = true },
            { name = 'room_id',          def = 'INT UNSIGNED NOT NULL', keyCol = true },
            { name = 'owner_identifier', def = "VARCHAR(96) NOT NULL DEFAULT ''" },
            { name = 'rented_at',        def = 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP' },
            { name = 'expires_at',       def = 'DATETIME NULL' },
        },
        indexes = {
            -- Non-unique on purpose: a character may hold several rooms in one hotel
            -- (Config.RentLimits.PerHotel). Was UNIQUE in older installs; dropped on upgrade.
            { name = 'idx_owner_per_hotel', cols = '`hotel_id`, `owner_identifier`' },
        },
    },
    {
        name = 'nexdev_hotel_room_keys',
        create = [[
CREATE TABLE IF NOT EXISTS `nexdev_hotel_room_keys` (
    `hotel_id` INT UNSIGNED NOT NULL,
    `room_id` INT UNSIGNED NOT NULL,
    `holder_identifier` VARCHAR(96) NOT NULL,
    `holder_name` VARCHAR(96) NULL,
    `granted_by` VARCHAR(96) NOT NULL,
    `granted_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`hotel_id`, `room_id`, `holder_identifier`),
    KEY `idx_holder_per_hotel` (`hotel_id`, `holder_identifier`),
    CONSTRAINT `fk_key_rental` FOREIGN KEY (`hotel_id`, `room_id`) REFERENCES `nexdev_hotel_rentals` (`hotel_id`, `room_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4]],
        columns = {
            { name = 'hotel_id',          def = 'INT UNSIGNED NOT NULL', keyCol = true },
            { name = 'room_id',           def = 'INT UNSIGNED NOT NULL', keyCol = true },
            { name = 'holder_identifier', def = "VARCHAR(96) NOT NULL DEFAULT ''", keyCol = true },
            { name = 'holder_name',       def = 'VARCHAR(96) NULL' },
            { name = 'granted_by',        def = "VARCHAR(96) NOT NULL DEFAULT ''" },
            { name = 'granted_at',        def = 'DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP' },
        },
        indexes = {
            -- Non-unique: with multiple rooms per hotel a holder can be given keys to
            -- more than one room in the same hotel. Was UNIQUE in older installs.
            { name = 'idx_holder_per_hotel', cols = '`hotel_id`, `holder_identifier`' },
        },
    },
}

-- ─── .sql file runner (fresh install + one-off migrations) ──

local function splitStatements(sql)
    local buf = {}
    for line in sql:gmatch('([^\n]*)\n?') do
        local trimmed = line:gsub('^%s+', '')
        if trimmed:sub(1, 2) == '--' or trimmed == '' then
            -- skip comment / blank
        else
            buf[#buf + 1] = line
        end
    end
    local joined = table.concat(buf, '\n')
    local stmts = {}
    for stmt in joined:gmatch('([^;]+)') do
        local t = stmt:gsub('^%s+', ''):gsub('%s+$', '')
        if t ~= '' then stmts[#stmts + 1] = t end
    end
    return stmts
end

-- Errors that are expected when a migration has already been applied — we don't
-- want to spam the console with "Skipped" lines for these every boot.
local SILENT_MIGRATION_ERRORS = {
    "check that it exists",       -- DROP INDEX / DROP COLUMN of something already gone
    "Duplicate key name",         -- ADD UNIQUE / ADD INDEX that already exists
    "Duplicate column name",      -- ADD COLUMN that already exists
    "doesn't exist",              -- CHANGE COLUMN of column already renamed
}

local function isExpectedMigrationDrift(err)
    err = tostring(err)
    for _, marker in ipairs(SILENT_MIGRATION_ERRORS) do
        if err:find(marker, 1, true) then return true end
    end
    return false
end

--- Locate a bundled .sql file. The files ship in imports/, but older layouts
--- kept them at the resource root — try both so neither breaks.
local function loadSqlFile(filename)
    local res = GetCurrentResourceName()
    for _, path in ipairs({ 'imports/' .. filename, filename }) do
        local sql = LoadResourceFile(res, path)
        if sql and sql ~= '' then return sql, path end
    end
    return nil
end

local function runFile(filename, allowFail)
    local sql, path = loadSqlFile(filename)
    if not sql then
        -- Not fatal: VerifySchema rebuilds the schema from the embedded
        -- definitions regardless of whether this file is present.
        print(('[nexdev_hotels] %s not found (looked in imports/ and resource root) — relying on the schema check.'):format(filename))
        return true
    end

    local skipped, total = 0, 0
    for _, stmt in ipairs(splitStatements(sql)) do
        total = total + 1
        local ok, err = pcall(MySQL.query.await, stmt)
        if not ok then
            if allowFail then
                if not isExpectedMigrationDrift(err) then
                    print(('[nexdev_hotels][%s] Skipped: %s'):format(path, tostring(err):sub(1, 200)))
                end
                skipped = skipped + 1
            else
                print(('[nexdev_hotels][%s] FAILED: %s'):format(path, err))
                print(('[nexdev_hotels] Offending statement:\n%s'):format(stmt))
                return false
            end
        end
    end
    if allowFail and skipped > 0 then
        print(('[nexdev_hotels][%s] %d/%d statements were no-ops (already applied).'):format(path, skipped, total))
    end
    return true
end

-- ─── INFORMATION_SCHEMA probes (universal SQL) ──────────────

local function tableExists(name)
    local count = MySQL.scalar.await([[
        SELECT COUNT(*) FROM information_schema.TABLES
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
    ]], { name })
    return (tonumber(count) or 0) > 0
end

local function columnExists(tbl, col)
    local count = MySQL.scalar.await([[
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
    ]], { tbl, col })
    return (tonumber(count) or 0) > 0
end

local function indexExists(tbl, idx)
    local count = MySQL.scalar.await([[
        SELECT COUNT(*) FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
    ]], { tbl, idx })
    return (tonumber(count) or 0) > 0
end

-- ─── DB SCHEMA CHECK ────────────────────────────────────────

--- Walk the whole expected schema. When `autofix` is true (the default) it
--- CREATEs any missing table, ADDs any missing column, and ADDs any missing
--- index. Returns a structured report describing exactly what it found and
--- repaired. Safe to run repeatedly; everything no-ops once present.
function VerifySchema(opts)
    opts = opts or {}
    local autofix = opts.autofix ~= false

    local report = {
        ok = true,
        tables = {},
        created = 0, columnsAdded = 0, indexesAdded = 0,
        problems = {},
    }
    local function problem(msg)
        report.ok = false
        report.problems[#report.problems + 1] = msg
    end

    for _, t in ipairs(SCHEMA) do
        local tr = {
            name = t.name, exists = false, created = false,
            columnsOk = 0, columnsTotal = #t.columns,
            addedColumns = {}, missingColumns = {},
            addedIndexes = {}, missingIndexes = {},
        }

        -- Table
        if not tableExists(t.name) then
            if autofix then
                local ok, err = pcall(MySQL.query.await, t.create)
                if ok and tableExists(t.name) then
                    tr.created = true
                    report.created = report.created + 1
                else
                    problem(('table `%s` is missing and could not be created: %s'):format(t.name, tostring(err)))
                end
            else
                problem(('table `%s` is missing'):format(t.name))
            end
        end
        tr.exists = tableExists(t.name)

        if tr.exists then
            -- Columns
            for _, c in ipairs(t.columns) do
                if columnExists(t.name, c.name) then
                    tr.columnsOk = tr.columnsOk + 1
                elseif c.keyCol then
                    -- Structural / primary-key column — never safe to bolt on
                    -- via ALTER. Its absence means the table was hand-created
                    -- with the wrong shape; flag for a manual re-import.
                    tr.missingColumns[#tr.missingColumns + 1] = c.name
                    problem(('`%s`.`%s` is missing (structural column — re-import imports/install.sql for this table)'):format(t.name, c.name))
                elseif autofix then
                    local ok, err = pcall(MySQL.update.await,
                        ('ALTER TABLE `%s` ADD COLUMN `%s` %s'):format(t.name, c.name, c.def))
                    if ok and columnExists(t.name, c.name) then
                        tr.addedColumns[#tr.addedColumns + 1] = c.name
                        tr.columnsOk = tr.columnsOk + 1
                        report.columnsAdded = report.columnsAdded + 1
                    else
                        tr.missingColumns[#tr.missingColumns + 1] = c.name
                        problem(('`%s`.`%s` could not be added: %s'):format(t.name, c.name, tostring(err)))
                    end
                else
                    tr.missingColumns[#tr.missingColumns + 1] = c.name
                    problem(('`%s`.`%s` is missing'):format(t.name, c.name))
                end
            end

            -- Secondary indexes (FK-backing indexes are created with the table)
            for _, idx in ipairs(t.indexes or {}) do
                if not indexExists(t.name, idx.name) then
                    if autofix then
                        local sql = ('ALTER TABLE `%s` ADD %s `%s` (%s)'):format(
                            t.name, idx.unique and 'UNIQUE INDEX' or 'INDEX', idx.name, idx.cols)
                        local ok, err = pcall(MySQL.update.await, sql)
                        if ok and indexExists(t.name, idx.name) then
                            tr.addedIndexes[#tr.addedIndexes + 1] = idx.name
                            report.indexesAdded = report.indexesAdded + 1
                        else
                            -- A missing index degrades performance / uniqueness
                            -- but the data still works, so don't fail the whole
                            -- check over it — just surface it.
                            tr.missingIndexes[#tr.missingIndexes + 1] = idx.name
                            report.problems[#report.problems + 1] =
                                ('index `%s` on `%s` could not be added: %s'):format(idx.name, t.name, tostring(err))
                        end
                    else
                        tr.missingIndexes[#tr.missingIndexes + 1] = idx.name
                    end
                end
            end
        end

        report.tables[#report.tables + 1] = tr
    end

    return report
end

--- Pretty-print a VerifySchema report to the server console.
function PrintSchemaReport(report)
    print('^5┌──────────────────────────────────────────────────────────┐^0')
    print('^5│^0  ^5DATABASE SCHEMA CHECK^0                                     ^5│^0')
    print('^5└──────────────────────────────────────────────────────────┘^0')
    for _, t in ipairs(report.tables) do
        local healthy = t.exists and #t.missingColumns == 0
        local mark = healthy and '^2 OK ^0' or '^1FAIL^0'
        local note = {}
        if t.created            then note[#note + 1] = 'created' end
        if #t.addedColumns  > 0 then note[#note + 1] = ('+%d col'):format(#t.addedColumns) end
        if #t.addedIndexes  > 0 then note[#note + 1] = ('+%d idx'):format(#t.addedIndexes) end
        local suffix = #note > 0 and ('  ^3(%s)^0'):format(table.concat(note, ', ')) or ''
        print(('  [%s] %-26s %2d/%-2d columns%s')
            :format(mark, t.name, t.columnsOk, t.columnsTotal, suffix))
        if not t.exists then
            print('         ^1└─ table missing and could not be created^0')
        elseif #t.missingColumns > 0 then
            print(('         ^1└─ missing column(s): %s^0'):format(table.concat(t.missingColumns, ', ')))
        end
        if #t.missingIndexes > 0 then
            print(('         ^3└─ missing index(es): %s^0'):format(table.concat(t.missingIndexes, ', ')))
        end
    end

    if report.created > 0 or report.columnsAdded > 0 or report.indexesAdded > 0 then
        print(('  ^3Repaired: %d table(s), %d column(s), %d index(es).^0')
            :format(report.created, report.columnsAdded, report.indexesAdded))
    end

    if report.ok then
        print('  ^2Result: PASS^0 — every table and column is present.')
    else
        print('  ^1Result: FAIL^0 — unresolved schema problems:')
        for _, p in ipairs(report.problems) do
            print('    ^1!^0 ' .. p)
        end
    end
    return report
end

function InstallSchema()
    SchemaReady = false

    -- 1. Fresh-install DDL. With allowFail=false a real failure (bad SQL,
    --    permissions) stops here — but a *missing* file is tolerated, since
    --    the schema check below can build everything from scratch anyway.
    if not runFile('install.sql', false) then
        print('[nexdev_hotels] install.sql failed — falling back to the embedded schema check.')
    end

    -- 2. One-off transforms for upgrading older installs (renames, dropped
    --    constraints). Drift is expected and silenced.
    runFile('migrations.sql', true)

    -- 2b. Self-healing drop of the legacy per-hotel UNIQUE constraints. These used
    --     to enforce "one room (and one key) per character per hotel"; with
    --     Config.RentLimits.PerHotel a character can hold several. Done here (not
    --     only in migrations.sql) so the upgrade applies even if that file is gone.
    --     Silent + idempotent — errors when already dropped are expected.
    pcall(MySQL.update.await, 'ALTER TABLE `nexdev_hotel_rentals` DROP INDEX `uniq_owner_per_hotel`')
    pcall(MySQL.update.await, 'ALTER TABLE `nexdev_hotel_room_keys` DROP INDEX `uniq_holder_per_hotel`')

    -- 3. Authoritative schema check + auto-repair. This is the real guarantee
    --    that every table and column exists, independent of the files above.
    local report = VerifySchema({ autofix = true })
    PrintSchemaReport(report)

    SchemaReady = report.ok
    return report
end

-- ─── On-demand admin command ────────────────────────────────
-- Re-run the schema check (and auto-repair) at any time from the live server,
-- without a restart. Gated to the configured admin groups.
local function adminAces()
    local list = {}
    for _, g in ipairs(Config.AdminGroups or { 'admin' }) do
        list[#list + 1] = 'group.' .. g
    end
    return list
end

if lib and lib.addCommand then
    lib.addCommand('hotelschemacheck', {
        help = 'Verify + auto-repair the nexdev_hotels database schema',
        restricted = adminAces(),
    }, function(source)
        local report = VerifySchema({ autofix = true })
        PrintSchemaReport(report)
        -- Re-flip the boot gate to match the live result.
        SchemaReady = report.ok
        if source and source > 0 then
            local msg
            if report.ok then
                msg = ('Schema check PASSED. Repaired %d table(s), %d column(s), %d index(es). See server console for details.')
                    :format(report.created, report.columnsAdded, report.indexesAdded)
            else
                msg = ('Schema check FAILED — %d unresolved problem(s). See server console.'):format(#report.problems)
            end
            TriggerClientEvent('nexdev_hotels:client:notify', source, msg, report.ok and 'success' or 'error')
        end
    end)
end
