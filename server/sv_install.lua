-- ═══════════════════════════════════════════════════════════
-- AUTO-INSTALLER + MIGRATION RUNNER
-- 1. install.sql → CREATE TABLE IF NOT EXISTS (fresh installs)
-- 2. migrations.sql → ALTER TABLE ADD COLUMN IF NOT EXISTS (existing installs)
-- Both are idempotent and safe to run on every boot.
-- ═══════════════════════════════════════════════════════════

SchemaReady = false

local function splitStatements(sql)
    local stmts, buf, inString = {}, {}, false
    for line in sql:gmatch('([^\n]*)\n?') do
        local trimmed = line:gsub('^%s+', '')
        if trimmed:sub(1, 2) == '--' or trimmed == '' then
            -- skip comment / blank
        else
            buf[#buf + 1] = line
        end
    end
    local joined = table.concat(buf, '\n')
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

local function runFile(filename, allowFail)
    local sql = LoadResourceFile(GetCurrentResourceName(), filename)
    if not sql or sql == '' then
        print(('[nex_hotels] %s missing — skipping.'):format(filename))
        return true
    end

    local skipped, total = 0, 0
    for _, stmt in ipairs(splitStatements(sql)) do
        total = total + 1
        local ok, err = pcall(MySQL.query.await, stmt)
        if not ok then
            if allowFail then
                if not isExpectedMigrationDrift(err) then
                    -- Genuinely unexpected — surface it
                    print(('[nex_hotels][%s] Skipped: %s'):format(filename, tostring(err):sub(1, 200)))
                end
                skipped = skipped + 1
            else
                print(('[nex_hotels][%s] FAILED: %s'):format(filename, err))
                print(('[nex_hotels] Offending statement:\n%s'):format(stmt))
                return false
            end
        end
    end
    if allowFail and skipped > 0 then
        print(('[nex_hotels][%s] %d/%d statements were no-ops (already applied).'):format(filename, skipped, total))
    end
    return true
end

-- ─── Programmatic migrations ────────────────────────────────
-- The bundled `migrations.sql` uses `ADD COLUMN IF NOT EXISTS` / `ADD INDEX
-- IF NOT EXISTS` syntax that only works on MariaDB 10.0.2+ / MySQL 8.0.29+.
-- For older databases, those statements silently fail and the column never
-- gets added — bug reports look like "Unknown column 'job_name'" days later.
--
-- These helpers query INFORMATION_SCHEMA first (universal SQL) and only run
-- the ALTER when the column/index is actually missing. Use them for any
-- migration that has to work on every supported MySQL/MariaDB version.

--- Add `column` to `tableName` if it doesn't exist yet. `definition` is the
--- column type + constraints, e.g. `'VARCHAR(96) NULL'`.
local function ensureColumn(tableName, column, definition)
    local count = MySQL.scalar.await([[
        SELECT COUNT(*) FROM information_schema.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
    ]], { tableName, column })
    if (tonumber(count) or 0) > 0 then return false end

    local ok, err = pcall(MySQL.update.await,
        ('ALTER TABLE `%s` ADD COLUMN `%s` %s'):format(tableName, column, definition))
    if not ok then
        print(('[nex_hotels] Could not add %s.%s: %s'):format(tableName, column, tostring(err)))
        return false
    end
    print(('[nex_hotels] Added missing column %s.%s'):format(tableName, column))
    return true
end

--- Add a non-unique index to `tableName` if no index with that name exists.
local function ensureIndex(tableName, indexName, columnExpr)
    local count = MySQL.scalar.await([[
        SELECT COUNT(*) FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?
    ]], { tableName, indexName })
    if (tonumber(count) or 0) > 0 then return false end

    local ok, err = pcall(MySQL.update.await,
        ('ALTER TABLE `%s` ADD INDEX `%s` (%s)'):format(tableName, indexName, columnExpr))
    if not ok then
        print(('[nex_hotels] Could not add index %s on %s: %s'):format(indexName, tableName, tostring(err)))
        return false
    end
    print(('[nex_hotels] Added missing index %s on %s(%s)'):format(indexName, tableName, columnExpr))
    return true
end

--- Programmatic migrations covering everything `migrations.sql` adds. Safe
--- to run repeatedly; each helper no-ops when the target already exists.
--- Add new entries here whenever you change schema.
local function runProgrammaticMigrations()
    -- v1.1: hotel ownership + job-locked management
    ensureColumn('nex_hotels', 'owner_identifier', 'VARCHAR(96) NULL')
    ensureColumn('nex_hotels', 'owner_name',       'VARCHAR(96) NULL')
    ensureColumn('nex_hotels', 'job_name',         'VARCHAR(64) NULL')
    ensureColumn('nex_hotels', 'purchased_at',     'DATETIME NULL')
    ensureIndex('nex_hotels', 'idx_owner', '`owner_identifier`')
    ensureIndex('nex_hotels', 'idx_job',   '`job_name`')
end

function InstallSchema()
    if not runFile('install.sql', false) then return end
    -- SQL-driven migrations first (covers users on modern DBs that support
    -- IF NOT EXISTS, plus any non-column DDL that's awkward to do programmatically).
    runFile('migrations.sql', true)
    -- Then INFORMATION_SCHEMA-driven migrations as a safety net for older DBs
    -- where IF NOT EXISTS isn't supported and the SQL above silently no-ops.
    pcall(runProgrammaticMigrations)
    print('[nex_hotels] Schema verified / migrated.')
    SchemaReady = true
end
