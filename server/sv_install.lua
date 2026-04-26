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

function InstallSchema()
    if not runFile('install.sql', false) then return end
    runFile('migrations.sql', true)
    print('[nex_hotels] Schema verified / migrated.')
    SchemaReady = true
end
