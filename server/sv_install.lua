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

local function runFile(filename, allowFail)
    local sql = LoadResourceFile(GetCurrentResourceName(), filename)
    if not sql or sql == '' then
        print(('[nex_hotels] %s missing — skipping.'):format(filename))
        return true
    end

    for _, stmt in ipairs(splitStatements(sql)) do
        local ok, err = pcall(MySQL.query.await, stmt)
        if not ok then
            if allowFail then
                -- Migration drift (already-renamed col, etc) — log & continue.
                print(('[nex_hotels][%s] Skipped: %s'):format(filename, tostring(err):sub(1, 200)))
            else
                print(('[nex_hotels][%s] FAILED: %s'):format(filename, err))
                print(('[nex_hotels] Offending statement:\n%s'):format(stmt))
                return false
            end
        end
    end
    return true
end

function InstallSchema()
    if not runFile('install.sql', false) then return end
    runFile('migrations.sql', true)
    print('[nex_hotels] Schema verified / migrated.')
    SchemaReady = true
end
