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
--- `charid`. Falls back to license if no framework can be reached. Returns nil
--- if no character is loaded yet (e.g. on the multichar screen).
---@param source number
---@return string|nil
function BridgeServer.GetIdentifier(source)
    if Config.Framework == 'qbox' then
        local ok, player = pcall(exports.qbx_core.GetPlayer, exports.qbx_core, source)
        if ok and player and player.PlayerData and player.PlayerData.citizenid then
            return player.PlayerData.citizenid
        end
    elseif Config.Framework == 'qbcore' then
        if BridgeServer.fw and BridgeServer.fw.Functions then
            local player = BridgeServer.fw.Functions.GetPlayer(source)
            if player and player.PlayerData and player.PlayerData.citizenid then
                return player.PlayerData.citizenid
            end
        end
    elseif Config.Framework == 'esx' then
        local xPlayer = BridgeServer.fw.GetPlayerFromId(source)
        if xPlayer and xPlayer.identifier then return xPlayer.identifier end
    elseif Config.Framework == 'ox' then
        local ok, player = pcall(exports.ox_core.GetPlayer, exports.ox_core, source)
        if ok and player and player.charid then return tostring(player.charid) end
    end
    -- Last-resort fallback so we never crash — but rentals will be account-wide,
    -- not character-wide, until the framework returns a citizenid.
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

--- Try to charge `amount` from the player's `Config.PaymentAccount`.
---@param source number
---@param amount number
---@return boolean ok
function BridgeServer.ChargePlayer(source, amount)
    if amount <= 0 then return true end
    local account = Config.PaymentAccount

    if Config.Framework == 'qbox' then
        local player = exports.qbx_core:GetPlayer(source)
        if not player then return false end
        return player.Functions.RemoveMoney(account, amount, 'nex_hotels:rent') == true
    elseif Config.Framework == 'qbcore' then
        local player = BridgeServer.fw.Functions.GetPlayer(source)
        if not player then return false end
        return player.Functions.RemoveMoney(account, amount, 'nex_hotels:rent') == true
    elseif Config.Framework == 'esx' then
        local xPlayer = BridgeServer.fw.GetPlayerFromId(source)
        if not xPlayer then return false end
        local fn = account == 'bank' and xPlayer.removeAccountMoney or xPlayer.removeMoney
        if account == 'bank' then
            if xPlayer.getAccount('bank').money < amount then return false end
            xPlayer.removeAccountMoney('bank', amount)
        else
            if xPlayer.getMoney() < amount then return false end
            xPlayer.removeMoney(amount)
        end
        return true
    end

    return false
end
