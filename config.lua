Config = {}

---@type 'qbox'|'esx'|'qbcore'|'ox'
Config.Framework = 'qbox'

-- Toggle to draw debug zones at every entrance / room door
Config.Debug = false

-- ─── Interaction style ──────────────────────────────────────────
-- Pick the one your server already uses.
--   'textui'  → ox_lib showTextUI prompt + key press to interact
--               (default; works out of the box, only needs ox_lib)
--   'target'  → ox_target eye-tracking — point at things, click an option
--               (requires the `ox_target` resource to be started)
-- If 'target' is chosen but ox_target isn't present, the script falls back
-- to 'textui' automatically and prints a warning to the F8 console.
---@type 'textui'|'target'
Config.Interact = 'textui'

-- Interaction key for textui mode (default: E = 38). Ignored when Config.Interact = 'target'.
Config.InteractKey = 38

-- Distance at which the "Front Desk" / "Check Out" prompt shows
Config.InteractDistance = 1.8

-- Screen fade duration (ms) when teleporting in/out of a room
Config.FadeDuration = 600

-- Default payment account: 'cash' | 'bank'
Config.PaymentAccount = 'bank'

-- ─── Rental duration ────────────────────────────────────────
Config.Rent = {
    MinDays = 1,    -- can't rent for less than this
    MaxDays = 30,   -- can't rent / extend beyond this in one transaction
    -- How often the server scans for and evicts expired rentals (ms).
    -- Lower = faster eviction; higher = less DB load. 60s is a good default.
    SweepIntervalMs = 60000,
}

-- ─── Hotel ownership ────────────────────────────────────────
-- Optional feature: lets players purchase entire hotels for a `retail_price`
-- and earn passive rental income. Off by default — when disabled, the admin UI
-- hides the retail price field and no purchase flow is available. Flip to
-- `true`, restart the resource, and the Pricing section appears in the admin
-- panel along with the rest of the ownership UX (TODO: not yet wired up).
Config.HotelOwnership = false

-- ─── Minibar (ox_inventory shop) ─────────────────────────────
-- Each room with a minibar coord registers a private shop with this stock.
-- Stock is per-room; restocked when the resource restarts. Item names must
-- match entries in your ox_inventory items list.
Config.Minibar = {
    { name = 'water',    price = 10, count = 50 },  -- drink
    { name = 'sandwich', price = 25, count = 50 },  -- food
}

-- Ace groups allowed to run /hoteladmin. Each entry is checked as `group.<name>`,
-- which matches the FiveM principal system (e.g. `add_principal identifier.xxx group.admin`).
-- Framework admin groups (qbox/qbcore "admin"/"god", esx "admin"/"superadmin") are also honored.
Config.AdminGroups = { 'admin' }

-- All hotel/room data lives in MySQL (see install.sql) and is managed in-game via /hoteladmin.
