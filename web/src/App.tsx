import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Hotel, PanelMode } from './types';
import { useNuiEvent } from './utils/useNuiEvent';
import { fetchNui } from './utils/fetchNui';
import { isEnvBrowser } from './utils/misc';
import { applyAccent } from './utils/theme';
import { Sidebar } from './components/Sidebar';
import { HotelDetail } from './components/HotelDetail';
import { CreateHotelModal } from './components/CreateHotelModal';
import { CreateRoomModal } from './components/CreateRoomModal';
import { RoomEditModal } from './components/RoomEditModal';
import { ConfirmModal } from './components/ConfirmModal';
import { PromptModal } from './components/PromptModal';
import { RentScreen } from './components/RentScreen';
import { DoorPrompt } from './components/DoorPrompt';

// Server-pushed config: feature flags + the theme accent color.
type ConfigPayload = {
  hotelOwnership?: boolean;
  rentMinDays?: number;
  rentMaxDays?: number;
  themeAccent?: string;
};

const MOCK_HOTELS: Hotel[] = [
  {
    id: 1,
    name: 'Opium Nights Hotel',
    description: 'A motel of the middle class for short vacations or people on the go.',
    image: 'https://gamesmods.net/uploads/posts/2020-08/1596258866_44a9fa-pgta5910046022.jpg',
    blip: { sprite: 475, color: 13, scale: 0.9, label: 'Opium Nights' },
    ped: { hash: 0x3293B9CE, x: -719.91, y: -2262.83, z: 13.46, heading: 184.25 },
    retail_price: 60000,
    interior_type: 'ipl',
    entrance: { x: -719.91, y: -2262.83, z: 13.46, heading: 0 },
    exit: { x: 0, y: 0, z: 0, heading: 0 },
    rooms: [
      { id: 1, label: 'Floor 1 / Room 1', floor_number: 1, room_number: 1, price: 10000, unlock_price: 10000, range: 12,
        entry: { x: -694.65, y: -2260.1, z: 30.4, heading: 0 },
        interior: { x: -694.78, y: -2261.28, z: 30.4, heading: 178.8 },
        storage:  { x: -697.11, y: -2262.51, z: 30.4 },
        clothing: { x: -697.57, y: -2268.24, z: 30.4 },
        minibar:  { x: -690.41, y: -2265.76, z: 30.4 },
        safe:     { x: -695.05, y: -2267.98, z: 30.4 } },
      { id: 2, label: 'Floor 1 / Room 2', floor_number: 1, room_number: 2, price: 10000, unlock_price: 10000, range: 12,
        entry: { x: -693.99, y: -2258.32, z: 30.4, heading: 0 } },
    ],
    elevators: [
      {
        id: 1, name: 'Main Elevator',
        stops: [
          { id: 1, label: 'Lobby',   sort_order: 0,  coords: { x: -719.91, y: -2262.83, z: 13.46, heading: 0 } },
          { id: 2, label: 'Floor 1', sort_order: 10, coords: { x: -694.65, y: -2260.10, z: 30.40, heading: 0 } },
          { id: 3, label: 'Floor 2', sort_order: 20, coords: { x: -694.65, y: -2260.10, z: 39.00, heading: 0 } },
        ],
      },
    ],
  },
  {
    id: 2, name: 'V Hotel',
    blip: { sprite: 475, color: 5, scale: 0.9, label: 'V Hotel' },
    retail_price: 80000, interior_type: 'mlo',
    entrance: { x: -1356.62, y: -1070.59, z: 7.23, heading: 0 },
    exit:     { x: -1356.62, y: -1070.59, z: 7.23, heading: 0 },
    rooms: [], elevators: [],
  },
];

export default function App() {
  const [open, setOpen] = useState(isEnvBrowser());
  const [hotels, setHotels] = useState<Hotel[]>(isEnvBrowser() ? MOCK_HOTELS : []);
  const [selectedId, setSelectedId] = useState<number | null>(isEnvBrowser() ? 1 : null);
  const [editingRoomId, setEditingRoomId] = useState<number | null>(null);
  const [showCreateHotel, setShowCreateHotel] = useState(false);
  const [showCreateRoom, setShowCreateRoom] = useState(false);
  // Whether the panel is the full /hoteladmin or the restricted /myhotel view.
  // Server pushes this in the 'open' message; defaults to admin for backward compat.
  const [mode, setMode] = useState<PanelMode>('admin');
  const [confirmState, setConfirmState] = useState<{
    title: string; message: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void;
  } | null>(null);

  // Feature flags pushed from the server (Config subset). Defaults assume nothing
  // optional is on, so the UI hides feature-gated sections until the server confirms.
  const [features, setFeatures] = useState<{
    hotelOwnership: boolean;
    rentMinDays: number;
    rentMaxDays: number;
  }>({ hotelOwnership: false, rentMinDays: 1, rentMaxDays: 30 });

  // While the admin is picking something in-world (door prop, etc.), hide the
  // entire NUI so it doesn't cover the aim point. State is preserved (await on
  // pickDoor stays pending) — we just turn the panel invisible.
  const [pickerKind, setPickerKind] = useState<string | null>(null);
  useNuiEvent<{ kind: string }>('pickerActive', (data) => setPickerKind(data?.kind ?? 'prop'));
  useNuiEvent<void>('pickerDone', () => setPickerKind(null));

  // Global door [E] keycap — renter only. Position + state pushed every frame
  // by Lua via World3dToScreen2d (normalized 0..1 screen coords).
  const [doorPrompt, setDoorPrompt] = useState<{
    x: number; y: number; locked: boolean; scale: number;
  } | null>(null);
  useNuiEvent<{ show: boolean; x?: number; y?: number; locked?: boolean; scale?: number }>(
    'doorPrompt',
    (data) => {
      if (!data?.show) {
        setDoorPrompt(null);
      } else {
        setDoorPrompt({
          x: data.x ?? 0.5,
          y: data.y ?? 0.5,
          locked: !!data.locked,
          scale: data.scale ?? 1,
        });
      }
    },
  );

  const [promptState, setPromptState] = useState<{
    title: string; label?: string; defaultValue?: string; placeholder?: string;
    confirmLabel?: string; onConfirm: (value: string) => void;
  } | null>(null);

  // Player rent screen (separate from admin panel)
  const [rentState, setRentState] = useState<{
    hotel: Hotel;
    occupancy: number[];   // array of taken room IDs (unambiguous over JSON)
    rental: { hotelId: number; roomId: number; expiresAt?: number | null } | null;
  } | null>(null);

  useNuiEvent<{ hotels: Hotel[]; config?: ConfigPayload; mode?: PanelMode }>('open', (data) => {
    setHotels(data?.hotels ?? []);
    if (data?.config) {
      const { themeAccent, ...flags } = data.config;
      setFeatures((prev) => ({ ...prev, ...flags }));
      applyAccent(themeAccent);
    }
    setMode(data?.mode === 'owner' ? 'owner' : 'admin');
    setSelectedId((data?.hotels ?? [])[0]?.id ?? null);
    setOpen(true);
  });
  useNuiEvent<ConfigPayload>('config', (data) => {
    if (!data) return;
    const { themeAccent, ...flags } = data;
    setFeatures((prev) => ({ ...prev, ...flags }));
    applyAccent(themeAccent);
  });
  useNuiEvent<{ hotels: Hotel[] }>('sync', (data) => {
    setHotels(data?.hotels ?? []);
  });
  useNuiEvent<void>('close', () => setOpen(false));

  // Helper: server may send an empty Lua table which JSON encodes as `[]` or
  // `{}` depending on the encoder. Normalize either form to a clean number[].
  const normalizeOccupancy = (raw: any): number[] => {
    if (!raw) return [];
    if (Array.isArray(raw)) return raw.map(Number).filter((n) => Number.isFinite(n));
    // Fallback for the legacy object form `{ "5": true }`
    return Object.keys(raw).filter((k) => raw[k]).map(Number).filter((n) => Number.isFinite(n));
  };

  useNuiEvent<{ hotel: Hotel; occupancy: any; rental: any; accent?: string }>('openRent', (data) => {
    if (!data?.hotel) return;
    applyAccent(data.accent);
    setRentState({ hotel: data.hotel, occupancy: normalizeOccupancy(data.occupancy), rental: data.rental ?? null });
  });
  useNuiEvent<{ hotel: Hotel; occupancy: any }>('syncRent', (data) => {
    setRentState((prev) => prev ? { ...prev, hotel: data.hotel, occupancy: normalizeOccupancy(data.occupancy) } : null);
  });
  useNuiEvent<{ occupancy: any }>('syncRentOccupancy', (data) => {
    setRentState((prev) => prev ? { ...prev, occupancy: normalizeOccupancy(data.occupancy) } : null);
  });
  useNuiEvent<{ rental: { hotelId: number; roomId: number; expiresAt?: number | null } | null }>('syncRentRental', (data) => {
    setRentState((prev) => prev ? { ...prev, rental: data.rental ?? null } : null);
  });
  useNuiEvent<void>('closeRent', () => setRentState(null));

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') void close(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const close = async () => {
    setOpen(false);
    await fetchNui('close');
  };

  const selected = hotels.find((h) => h.id === selectedId) ?? null;
  const editingRoom = selected?.rooms.find((r) => r.id === editingRoomId) ?? null;

  const askConfirm = (
    title: string, message: string, onConfirm: () => void,
    opts?: { confirmLabel?: string; danger?: boolean },
  ) => setConfirmState({ title, message, onConfirm, ...opts });

  const askPrompt = (
    title: string, onConfirm: (value: string) => void,
    opts?: { label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string },
  ) => setPromptState({ title, onConfirm, ...opts });

  // Rent screen renders independently of the admin panel. Wrapped in
  // AnimatePresence so it fades out (not just in) when dismissed.
  const rentScreen = (
    <AnimatePresence>
      {rentState && (
        <RentScreen
          key="rent"
          hotel={rentState.hotel}
          occupancy={rentState.occupancy}
          rental={rentState.rental}
          ownershipEnabled={features.hotelOwnership}
          onClose={async () => {
            setRentState(null);
            await fetchNui('rentClose');
          }}
          onAskConfirm={askConfirm}
        />
      )}
    </AnimatePresence>
  );

  // Global confirm + prompt modals — must render whether the admin panel
  // is open or only the rent screen is, otherwise dialogs from the rent UI
  // would set state but never mount. AnimatePresence gives them fade in/out.
  const globalDialogs = (
    <>
      <AnimatePresence>
        {confirmState && (
          <ConfirmModal
            key="confirm"
            title={confirmState.title}
            message={confirmState.message}
            confirmLabel={confirmState.confirmLabel}
            danger={confirmState.danger}
            onCancel={() => setConfirmState(null)}
            onConfirm={async () => {
              const fn = confirmState.onConfirm;
              setConfirmState(null);
              await fn();
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {promptState && (
          <PromptModal
            key="prompt"
            title={promptState.title}
            label={promptState.label}
            defaultValue={promptState.defaultValue}
            placeholder={promptState.placeholder}
            confirmLabel={promptState.confirmLabel}
            onCancel={() => setPromptState(null)}
            onConfirm={async (v) => {
              const fn = promptState.onConfirm;
              setPromptState(null);
              await fn(v);
            }}
          />
        )}
      </AnimatePresence>
    </>
  );

  // While picking, hide the panel visually but keep it mounted so any pending
  // `await fetchNui` promise (e.g. door picker) can still resolve back into
  // local component state without losing it.
  const hideForPicker = pickerKind ? 'invisible pointer-events-none' : '';

  return (
    <>
      {/* Admin panel — fades + scales in AND out */}
      <AnimatePresence>
        {open && (
          <motion.div
            key="admin-panel"
            className={`absolute inset-0 flex items-center justify-center ${hideForPicker}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
          >
            {/* Layered backdrop — opaque, no backdrop-filter (CEF doesn't render it) */}
            <div className="absolute inset-0 bg-gradient-to-br from-black/92 via-black/88 to-black/95" />
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'radial-gradient(ellipse 900px 700px at 50% 28%, rgb(var(--nex-accent-rgb) / 0.06), transparent 65%),' +
                  'radial-gradient(ellipse 600px 500px at 80% 90%, rgb(var(--nex-accent-rgb) / 0.03), transparent 60%)',
              }}
            />
            {/* Vignette */}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{ background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(0,0,0,0.45) 100%)' }}
            />

            {/* Panel */}
            <motion.div
              className="relative w-[1140px] h-[700px] flex bg-gradient-panel rounded-nex-lg shadow-panel overflow-hidden"
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.16, ease: 'easeIn' } }}
              transition={{ type: 'spring', stiffness: 380, damping: 32, mass: 0.8 }}
            >
              {/* Top accent line */}
              <div className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-nex-accent/40 to-transparent pointer-events-none" />

              <Sidebar
                hotels={hotels}
                selectedId={selectedId}
                onSelect={setSelectedId}
                onCreate={() => setShowCreateHotel(true)}
                onClose={close}
                mode={mode}
              />

              <div className="flex-1 overflow-hidden bg-nex-surface/40">
                {selected ? (
                  <HotelDetail
                    hotel={selected}
                    features={features}
                    mode={mode}
                    onAddRoom={() => setShowCreateRoom(true)}
                    onEditRoom={setEditingRoomId}
                    onAskConfirm={askConfirm}
                    onAskPrompt={askPrompt}
                    onDeleted={() => setSelectedId(null)}
                  />
                ) : (
                  <EmptyState mode={mode} />
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin modals — kept under hideForPicker so they vanish (but stay
          mounted) while the player is picking a prop/coord in the world. */}
      <div className={hideForPicker}>
        <AnimatePresence>
          {open && showCreateHotel && (
            <CreateHotelModal
              key="createHotel"
              onClose={() => setShowCreateHotel(false)}
              onCreate={async (payload) => {
                await fetchNui('createHotel', payload);
                setShowCreateHotel(false);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {open && showCreateRoom && selected && (
            <CreateRoomModal
              key="createRoom"
              hotel={selected}
              onClose={() => setShowCreateRoom(false)}
              onCreate={async (payload) => {
                await fetchNui('createRoom', { hotelId: selected.id, ...payload });
                setShowCreateRoom(false);
              }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {open && editingRoom && selected && (
            <RoomEditModal
              key="editRoom"
              hotel={selected}
              room={editingRoom}
              onClose={() => setEditingRoomId(null)}
              onSave={async (patch) => {
                await fetchNui('updateRoom', { hotelId: selected.id, roomId: editingRoom.id, ...patch });
                setEditingRoomId(null);
              }}
              onAskDelete={() => askConfirm(
                'Delete Room',
                `Permanently delete "${editingRoom.label}"? This cannot be undone.`,
                async () => {
                  await fetchNui('deleteRoom', { hotelId: selected.id, roomId: editingRoom.id });
                  setEditingRoomId(null);
                },
                { confirmLabel: 'Delete Room', danger: true },
              )}
              onTeleportTo={(coords) => fetchNui('teleport', coords)}
            />
          )}
        </AnimatePresence>
      </div>

      {/* Rent screen + global dialogs — independent of the admin panel, also
          hidden while picking. */}
      <div className={hideForPicker}>
        {rentScreen}
        {globalDialogs}
      </div>

      {/* Always-visible overlays */}
      {pickerKind && <PickerHUD />}
      {doorPrompt && <DoorPrompt {...doorPrompt} />}
    </>
  );
}

function PickerHUD() {
  return (
    <div className="fixed inset-0 z-[80] pointer-events-none flex items-end justify-center pb-12 animate-fade-in">
      <div className="px-5 py-3 rounded-nex-lg bg-black/85 border border-white/15 shadow-modal text-[12px] text-nex-bright flex items-center gap-3">
        <span className="inline-flex w-2 h-2 rounded-full bg-white animate-glow-pulse" />
        <span>
          Aim at the prop and <span className="font-mono bg-white/10 px-1.5 py-0.5 rounded">Left&nbsp;Click</span> to capture,{' '}
          <span className="font-mono bg-white/10 px-1.5 py-0.5 rounded">⌫</span> to cancel.
        </span>
      </div>
    </div>
  );
}

function EmptyState({ mode }: { mode: PanelMode }) {
  return (
    <div className="h-full flex items-center justify-center">
      <div className="text-center max-w-xs">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-gradient-accent flex items-center justify-center text-2xl shadow-glow-accent mb-5 animate-glow-pulse">
          🏨
        </div>
        <h3 className="text-base font-semibold text-nex-bright">Select a hotel</h3>
        <p className="text-xs text-nex-muted mt-1.5 leading-relaxed">
          {mode === 'owner'
            ? <>Pick one of your hotels from the sidebar<br />to manage its rooms.</>
            : <>Pick one from the sidebar to manage its rooms,<br />or create a new hotel from scratch.</>}
        </p>
      </div>
    </div>
  );
}
