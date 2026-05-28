-- ===========================================================================
-- NEX Development | Version Check
-- ===========================================================================
-- Drop-in, server-side update notifier for NEX scripts.
-- Compares the local fxmanifest `version` against the manifest hosted in
-- the public `nexdevelopmentx/versions` repo (one JSON file per script).
--
-- Remote URL resolved at runtime:
--   https://raw.githubusercontent.com/nexdevelopmentx/versions/main/<resource>.json
--
-- Expected JSON shape:
--   {
--       "version": "1.0.2",
--       "release_date": { "day": 28, "month": 5, "year": 2026 },
--       "notes": "Short summary of what changed."
--   }
-- ===========================================================================

local CONFIG = {
    github_org    = 'nexdevelopmentx',
    versions_repo = 'versions',
    github_branch = 'main',
    docs_base     = 'https://docs.nexdevelopment.xyz/',
    download_base = 'https://portal.cfx.re/assets/granted-assets?search=',
    box_width     = 65,
}

CreateThread(function()
    Wait(5000)

    local resource_name   = GetCurrentResourceName()
    local current_version = GetResourceMetadata(resource_name, 'version', 0)
    if not current_version or current_version == '' then
        Citizen.Trace(('^3[%s] NEX version check skipped: no `version` set in fxmanifest.^0\n'):format(resource_name))
        return
    end

    local url = ('https://raw.githubusercontent.com/%s/%s/%s/%s.json'):format(
        CONFIG.github_org, CONFIG.versions_repo, CONFIG.github_branch, resource_name
    )

    PerformHttpRequest(url, function(status, body)
        if not body or status ~= 200 then
            Citizen.Trace(('^3[%s] NEX version check unavailable (HTTP %s).^0\n'):format(resource_name, tostring(status)))
            return
        end

        local ok, data = pcall(json.decode, body)
        if not ok or type(data) ~= 'table' or not data.version then
            Citizen.Trace(('^3[%s] NEX version check: malformed version.json on remote.^0\n'):format(resource_name))
            return
        end

        local function semver(v)
            local a, b, c = string.match(tostring(v), '(%d+)%.(%d+)%.(%d+)')
            return { tonumber(a) or 0, tonumber(b) or 0, tonumber(c) or 0 }
        end

        local cur = semver(current_version)
        local new = semver(data.version)

        local function is_newer(n, c)
            for i = 1, 3 do
                if n[i] > c[i] then return true end
                if n[i] < c[i] then return false end
            end
            return false
        end

        if not is_newer(new, cur) then return end

        local mismatch = {}
        for i = 1, 3 do mismatch[i] = cur[i] ~= new[i] end

        local function colorize(parts, change_color)
            local out = ''
            for i = 1, 3 do
                local col = mismatch[i] and change_color or '^5'
                out = out .. col .. tostring(parts[i]) .. '^0'
                if i < 3 then out = out .. '^5.^0' end
            end
            return out
        end

        local cur_colored = colorize(cur, '^1')
        local new_colored = colorize(new, '^2')

        local release_label = 'Unknown'
        local rd = data.release_date
        if type(rd) == 'table' and rd.day and rd.month and rd.year then
            local diff = math.floor(os.difftime(
                os.time(),
                os.time{ day = rd.day, month = rd.month, year = rd.year }
            ) / 86400)
            if diff <= 0 then
                release_label = 'Today'
            elseif diff == 1 then
                release_label = 'Yesterday'
            else
                release_label = ('%d days ago'):format(diff)
            end
        end

        local docs_link     = CONFIG.docs_base .. (resource_name:gsub('_', '-'))
        local download_link = CONFIG.download_base .. resource_name
        local notes         = tostring(data.notes or 'See the changelog for details.')

        local W = CONFIG.box_width

        local function vlen(s)
            s = s:gsub('%^%d', '')
            local _, n = s:gsub('[%z\1-\127\194-\244][\128-\191]*', '')
            return n
        end

        local function row(inner)
            local n = vlen(inner)
            if n < W then inner = inner .. string.rep(' ', W - n) end
            return ('^5║^0%s^5║^0'):format(inner)
        end

        local function bar(left, right)
            return ('^5%s%s%s^0'):format(left, string.rep('═', W), right)
        end

        local function centered(s)
            local n = vlen(s)
            if n >= W then return s end
            local pad = W - n
            local l = math.floor(pad / 2)
            return string.rep(' ', l) .. s .. string.rep(' ', pad - l)
        end

        local function wrap_text(s, indent_width)
            local max = W - indent_width
            local lines, rem = {}, tostring(s)
            while vlen(rem) > max do
                local cut = max
                for i = max, math.floor(max / 2), -1 do
                    if rem:sub(i, i) == ' ' then cut = i - 1; break end
                end
                table.insert(lines, rem:sub(1, cut))
                rem = (rem:sub(cut + 1)):gsub('^%s+', '')
            end
            if #rem > 0 or #lines == 0 then table.insert(lines, rem) end
            return lines
        end

        local function field(label, value, value_color)
            value_color = value_color or '^7'
            local gutter = (' ^7%-10s^0'):format(label)
            local indent = vlen(gutter)
            local chunks = wrap_text(value, indent)
            local rows = {}
            for i, chunk in ipairs(chunks) do
                local prefix = (i == 1) and gutter or string.rep(' ', indent)
                table.insert(rows, prefix .. value_color .. chunk .. '^0')
            end
            return rows
        end

        local function field_raw(label, raw_value)
            local gutter = (' ^7%-10s^0'):format(label)
            return gutter .. raw_value
        end

        local out = {}
        local function push(s) table.insert(out, s) end

        push(bar('╔', '╗'))
        push(row(centered('^5NEX DEVELOPMENT ^7• ^5UPDATE AVAILABLE^0')))
        push(bar('╠', '╣'))
        for _, r in ipairs(field('Resource:', resource_name, '^5')) do push(row(r)) end
        push(row(field_raw('Current:', cur_colored)))
        push(row(field_raw('Latest:',  new_colored .. '   ^7(Released ^3' .. release_label .. '^7)^0')))
        push(row(''))
        for _, r in ipairs(field('Notes:',     notes,         '^7')) do push(row(r)) end
        for _, r in ipairs(field('Changelog:', docs_link,     '^3')) do push(row(r)) end
        for _, r in ipairs(field('Download:',  download_link, '^3')) do push(row(r)) end
        push(bar('╚', '╝'))

        Citizen.Trace('\n')
        for _, line in ipairs(out) do
            Citizen.Trace(line .. '\n')
        end
        Citizen.Trace('\n')
    end, 'GET')
end)
