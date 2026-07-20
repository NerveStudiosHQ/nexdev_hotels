# nexdev_hotels — Admin UI

React + Vite + Tailwind. Source for the `/hoteladmin` panel.

## Build (required before running in-game)

```bash
cd web
npm install
npm run build
```

This emits `web/build/` which the resource's `fxmanifest.lua` references via `ui_page` + `files`.

## Browser dev (optional)

```bash
npm run dev
```

Opens at `http://localhost:3000`. The app auto-detects browser mode via `isEnvBrowser()` and:
- shows a violet backdrop so the panel is readable
- seeds a mock hotel + rooms so you can iterate on the layout
- logs NUI calls to the console instead of POSTing to a non-existent CFX endpoint

## NUI message protocol

**Server → UI** (`SendNUIMessage`):
- `{ action: 'open',  data: { hotels: Hotel[] } }` — show panel
- `{ action: 'sync',  data: { hotels: Hotel[] } }` — refresh data while open
- `{ action: 'close' }`

**UI → client** (`fetchNui` POST):
- `close`
- `createHotel { name, blip? }` — client adds current player coords as entrance/exit
- `updateHotel { id, name?, set_entrance?, set_exit?, blip?, description? }`
- `deleteHotel { id }`
- `createRoom { hotelId, label, price, floor_number, room_number }` — client adds current coords as entry
- `updateRoom { hotelId, roomId, label?, price?, ..., set_entry?, set_interior?, set_storage?, set_clothing?, set_safe?, set_minibar? }`
- `deleteRoom { hotelId, roomId }`
- `teleport { x, y, z, heading? }` — quick navigate while editing

The "set\_X" booleans tell the client to capture the player's current position and substitute it into that field before forwarding to the server.
