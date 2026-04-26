BridgeServer = {}

if Config.Framework == 'esx' then
    BridgeServer.fw = exports['es_extended']:getSharedObject()
elseif Config.Framework == 'qbcore' then
    BridgeServer.fw = exports['qb-core']:GetCoreObject()
end

--- Is the player an admin? Checks Config.AdminGroups (as `group.<name>` aces) + framework groups.
---@param source number
---@return boolean
function BridgeServer.IsAdmin(source)
    local src = tostring(source)
    for _, group in ipairs(Config.AdminGroups or {}) do
        if IsPlayerAceAllowed(src, 'group.' .. group) then return true end
    end

    if Config.Framework == 'qbox' then
        local ok, player = pcall(exports.qbx_core.GetPlayer, exports.qbx_core, source)
        if ok and player then
            local group = player.PlayerData and player.PlayerData.group
            if group == 'admin' or group == 'god' then return true end
        end
    elseif Config.Framework == 'qbcore' then
        if BridgeServer.fw and BridgeServer.fw.Functions then
            if BridgeServer.fw.Functions.HasPermission(source, 'admin') then return true end
            if BridgeServer.fw.Functions.HasPermission(source, 'god') then return true end
        end
    elseif Config.Framework == 'esx' then
        local xPlayer = BridgeServer.fw.GetPlayerFromId(source)
        if xPlayer then
            local group = xPlayer.getGroup()
            if group == 'admin' or group == 'superadmin' or group == 'god' then return true end
        end
    end

    return false
end

--- Per-character persistent identifier. Qbox/qbcore use `citizenid`, ESX uses
--- the player identifier (license-based — ESX has no character concept), Ox uses
--- `charid`. **Returns nil** if no character is loaded yet (e.g. on the multichar
--- screen) for any character-based framework. Callers should retry shortly when
--- nil is returned. ESX returns a license-based identifier directly since it has
--- no character concept.
---@param source number
---@return string|nil
function BridgeServer.GetIdentifier(source)
    if Config.Framework == 'qbox' then
        local ok, player = pcall(exports.qbx_core.GetPlayer, exports.qbx_core, source)
        if ok and player and player.PlayerData and player.PlayerData.citizenid then
            return player.PlayerData.citizenid
        end
        return nil  -- character not loaded yet — caller should retry
    elseif Config.Framework == 'qbcore' then
        if BridgeServer.fw and BridgeServer.fw.Functions then
            local player = BridgeServer.fw.Functions.GetPlayer(source)
            if player and player.PlayerData and player.PlayerData.citizenid then
                return player.PlayerData.citizenid
            end
        end
        return nil
    elseif Config.Framework == 'ox' then
        local ok, player = pcall(exports.ox_core.GetPlayer, exports.ox_core, source)
        if ok and player and player.charid then return tostring(player.charid) end
        return nil
    elseif Config.Framework == 'esx' then
        local xPlayer = BridgeServer.fw.GetPlayerFromId(source)
        if xPlayer and xPlayer.identifier then return xPlayer.identifier end
        return nil
    end
    -- Unknown framework: fall back to license. Rentals will be per-account.
    for i = 0, GetNumPlayerIdentifiers(source) - 1 do
        local id = GetPlayerIdentifier(source, i)
        if id and id:sub(1, 8) == 'license:' then return id end
    end
    return GetPlayerIdentifier(source, 0)
end

--- Refund (give) `amount` to the player's `Config.PaymentAccount`.
---@param source number
---@param amount number
---@return boolean ok
function BridgeServer.RefundPlayer(source, amount)
    if amount <= 0 then return true end
    local account = Config.PaymentAccount

    if Config.Framework == 'qbox' then
        local player = exports.qbx_core:GetPlayer(source)
        if not player then return false end
        return player.Functions.AddMoney(account, amount, 'nex_hotels:refund') == true
    elseif Config.Framework == 'qbcore' then
        local player = BridgeServer.fw.Functions.GetPlayer(source)
        if not player then return false end
        return player.Functions.AddMoney(account, amount, 'nex_hotels:refund') == true
    elseif Config.Framework == 'esx' then
        local xPlayer = BridgeServer.fw.GetPlayerFromId(source)
        if not xPlayer then return false end
        if account == 'bank' then xPlayer.addAccountMoney('bank', amount) else xPlayer.addMoney(amount) end
        return true
    end
    return false
end

--- Try to charge `amount` from the player.
--- Tries `Config.PaymentAccount` first; if that account doesn't have enough,
--- falls back to the OTHER account. Only fails if neither bank nor cash can
--- cover the cost.
---@param source number
---@param amount number
---@return boolean ok
function BridgeServer.ChargePlayer(source, amount)
    if amount <= 0 then return true end
    local primary   = Config.PaymentAccount
    local secondary = (primary == 'bank') and 'cash' or 'bank'

    if Config.Framework == 'qbox' then
        local player = exports.qbx_core:GetPlayer(source)
        if not player then return false end
        local money = player.PlayerData.money or {}
        local function take(acct)
            if (money[acct] or 0) < amount then return false end
            return player.Functions.RemoveMoney(acct, amount, 'nex_hotels:rent') == true
        end
        if take(primary) then return true end
        if take(secondary) then return true end
        return false
    elseif Config.Framework == 'qbcore' then
        local player = BridgeServer.fw.Functions.GetPlayer(source)
        if not player then return false end
        local money = player.PlayerData.money or {}
        local function take(acct)
            if (money[acct] or 0) < amount then return false end
            return player.Functions.RemoveMoney(acct, amount, 'nex_hotels:rent') == true
        end
        if take(primary) then return true end
        if take(secondary) then return true end
        return false
    elseif Config.Framework == 'esx' then
        local xPlayer = BridgeServer.fw.GetPlayerFromId(source)
        if not xPlayer then return false end
        local function take(acct)
            if acct == 'bank' then
                if (xPlayer.getAccount('bank').money or 0) < amount then return false end
                xPlayer.removeAccountMoney('bank', amount)
            else
                if (xPlayer.getMoney() or 0) < amount then return false end
                xPlayer.removeMoney(amount)
            end
            return true
        end
        if take(primary) then return true end
        if take(secondary) then return true end
        return false
    end

    return false
end
