# Changelog

All notable changes to **nexdev_hotels**. The latest entry here is what gets
published to the release post, so keep the top section curated.

## v1.0.7 — 2026-07-16

## Added
- **Fully localized management panel** — every string in the admin (`/hoteladmin`) and owner (`/myhotel`) interface now comes from the locale files: the sidebar, hotel details (coordinates, description, map blip, front-desk ped, pricing & interior, ownership), the rooms & elevators tabs, all create/edit modals, confirm/prompt dialogs, button tooltips, the in-world picker HUD, and the door keycap. Spanish ships fully translated; a translation that omits a key still falls back to English automatically, same as before.

## Notes
- 152 new `ui` keys in `locales/<code>.json`. If you maintain a custom locale file, copy the new block from `en.json` and translate at your leisure — nothing breaks if you don't.

## Changed Files
- `locales/en.json`, `locales/es.json` — new management-panel `ui` keys.
- `web/src/**` — management components read every string from the locale provider.
- `web/build/**` — the compiled UI is now committed to the repo.
- `fxmanifest.lua` — version bump.

## v1.0.6 — 2026-06-26

## Added
- **Take-only recovery locker** — the front-desk recovery locker (where a room's storage + safe contents are moved when a rental ends) can now be made retrieve-only. Renters can still pull their recovered belongings out, but can no longer deposit items into it, so it can't be abused as a free, oversized stash. Toggle with the new **`Config.RecoveryTakeOnly`** (on by default); set it to `false` to keep the old freely-storable behavior. The automatic transfer of a room's items into the locker when a rental ends is unaffected either way.

## Notes
- Enforced entirely server-side via an `ox_inventory` `swapItems` hook, so it applies to every renter with no client changes. If your `ox_inventory` build predates `registerHook`, the feature safely no-ops back to the old behavior instead of erroring.

## Changed Files
- `config.lua` — new `Config.RecoveryTakeOnly` option.
- `server/sv_main.lua` — deposit-blocking hook for recovery lockers.
- `fxmanifest.lua` — version bump.

## v1.0.3-hotfix1 — 2026-05-29

## Fixed
- **Noisy ESX console log** — the periodic `Gave up trying to attach rental … (no citizenid)` line could spam the server console when a player sat on the loading/character‑selection screen for more than 30s. The message was misleading on ESX (it checks the ESX `identifier`, not a citizenid) and harmless (the `playerLoaded` handler still attaches the rental once the character loads). It's now reworded and gated behind `Config.Debug`, so a normal server stays quiet.

## v1.0.3 — 2026-05-29

The biggest update yet — a ground-up interface redesign, a fully self-installing
database, and a recolorable theme, all backwards-compatible with your existing
hotels.

## Added
- **Configurable accent color** — set `Config.Theme.AccentColor` to any hex (`#0EA5E9`) or `R,G,B` value and the whole interface recolors instantly. Text sitting on the accent auto-switches between black and white, so it stays crisp on any color you pick.
- **Self-installing, self-healing database** — every table is auto-created on boot and a full schema check repairs any missing table, column, or index. Verify or repair it live anytime with the new **`/hotelschemacheck`** admin command.
- **Server-side update notifier** — a clean, boxed console notice whenever a newer version is available.
- **Image guidance in the README** — recommended sizes and URL rules for the hotel/room photos.

## Changed
- **Complete "state of the art" UI overhaul** — faux-glass panels floating over a clear, vignetted view of the world, cinematic image heroes for each hotel and the front desk, and fluid motion everywhere: spring-loaded panels, a sliding tab indicator, staggered lists, 3D-tilt room cards, count-up stats, and smooth fade in/out on every menu.
- **Typography & readability** — the entire UI now uses the **Inter** font, secondary text is brighter and easier to read, and the shouty ALL-CAPS labels are gone in favor of clean normal-case.
- **Nicer "Occupied" rooms** — a hazard-striped card with a spring-in lock badge replaces the old strikethrough.
- Admin panel header renamed to **Hotel Management**.

## Fixed
- **Admins getting "Not authorized"** — `group.admin` users could open `/hoteladmin` but were denied on every edit. Authorization now accepts the same permission that opens the panel, so "can open" and "can edit" always stay in lock-step.

## Notes
- Large release (new web build + database/bridge changes) — a **full reinstall is recommended**. Your `config.lua` is escrow-ignored, so just back it up and drop it back in afterward.
- Tip: pick a **bright/vivid** accent color — the design is tuned for the accent to read as a light highlight against the near-black panels.

## Changed Files
All files — full reinstall recommended.
