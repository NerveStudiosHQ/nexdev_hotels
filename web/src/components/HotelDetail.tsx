import { forwardRef, useLayoutEffect, useRef, useState } from 'react';
import type { Hotel, Room, Elevator, ElevatorStop } from '../types';
import { fetchNui } from '../utils/fetchNui';
import {
  FiEdit2, FiMapPin, FiTrash2, FiPlus, FiHome, FiLogOut, FiPackage,
  FiUser, FiLock, FiCoffee, FiGrid, FiNavigation, FiArrowUp,
} from 'react-icons/fi';

type AskConfirm = (
  title: string, message: string, onConfirm: () => void,
  opts?: { confirmLabel?: string; danger?: boolean },
) => void;

type AskPrompt = (
  title: string, onConfirm: (value: string) => void,
  opts?: { label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string },
) => void;

interface Props {
  hotel: Hotel;
  onAddRoom: () => void;
  onEditRoom: (id: number) => void;
  onAskConfirm: AskConfirm;
  onAskPrompt: AskPrompt;
  onDeleted: () => void;
}

const fmt = (c?: { x: number; y: number; z: number } | null) =>
  c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}` : '—';

export function HotelDetail({ hotel, onAddRoom, onEditRoom, onAskConfirm, onAskPrompt, onDeleted }: Props) {
  const [tab, setTab] = useState<'details' | 'rooms' | 'elevators'>('details');
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(hotel.name);

  const renameSubmit = async () => {
    if (name && name !== hotel.name) await fetchNui('updateHotel', { id: hotel.id, name });
    setRenaming(false);
  };

  const requestDelete = () => onAskConfirm(
    'Delete Hotel',
    `Permanently delete "${hotel.name}" and all ${hotel.rooms.length} room${hotel.rooms.length === 1 ? '' : 's'}? This cannot be undone.`,
    async () => {
      await fetchNui('deleteHotel', { id: hotel.id });
      onDeleted();
    },
    { confirmLabel: 'Delete Hotel', danger: true },
  );

  return (
    <div className="h-full flex flex-col">
      <header className="px-7 pt-5 pb-4 border-b border-nex-border flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          {renaming ? (
            <input
              autoFocus value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={renameSubmit}
              onKeyDown={(e) => e.key === 'Enter' ? renameSubmit() : e.key === 'Escape' && setRenaming(false)}
              className="nex-input text-base font-semibold"
            />
          ) : (
            <div className="flex items-center gap-2 group">
              <h2 className="text-[17px] font-semibold text-nex-bright truncate tracking-tight">{hotel.name}</h2>
              <button onClick={() => setRenaming(true)} className="nex-btn-ghost p-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                <FiEdit2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div className="text-[11px] text-nex-muted mt-1 flex items-center gap-2.5">
            <span className="font-mono text-nex-dim">#{hotel.id}</span>
            <Sep />
            <span>{hotel.rooms.length} rooms</span>
            {hotel.interior_type && (<>
              <Sep />
              <span className="uppercase tracking-[0.08em] font-semibold text-nex-accent-soft">{hotel.interior_type}</span>
            </>)}
            {hotel.retail_price > 0 && (<>
              <Sep />
              <span className="font-mono">${hotel.retail_price.toLocaleString()}</span>
            </>)}
          </div>
        </div>
        <button onClick={requestDelete} className="nex-btn-danger">
          <FiTrash2 className="w-3.5 h-3.5" /> Delete
        </button>
      </header>

      <Tabs tab={tab} onChange={setTab} roomsCount={hotel.rooms.length} elevatorsCount={hotel.elevators.length} />

      <div className="flex-1 overflow-y-auto p-7 animate-fade-in" key={tab}>
        {tab === 'details' && <DetailsTab hotel={hotel} />}
        {tab === 'rooms'   && <RoomsTab hotel={hotel} onAdd={onAddRoom} onEdit={onEditRoom} />}
        {tab === 'elevators' && <ElevatorsTab hotel={hotel} onAskConfirm={onAskConfirm} onAskPrompt={onAskPrompt} />}
      </div>
    </div>
  );
}

function Sep() { return <span className="w-1 h-1 rounded-full bg-nex-dim" />; }

/* ─── Animated tab indicator ────────────────────────────────── */
type Tab = 'details' | 'rooms' | 'elevators';

function Tabs({ tab, onChange, roomsCount, elevatorsCount }: {
  tab: Tab; onChange: (t: Tab) => void; roomsCount: number; elevatorsCount: number;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const refs: Record<Tab, React.RefObject<HTMLButtonElement | null>> = {
    details:   useRef<HTMLButtonElement | null>(null),
    rooms:     useRef<HTMLButtonElement | null>(null),
    elevators: useRef<HTMLButtonElement | null>(null),
  };
  const [indicator, setIndicator] = useState({ left: 0, width: 0 });

  useLayoutEffect(() => {
    const target = refs[tab].current;
    if (!target || !containerRef.current) return;
    const cBox = containerRef.current.getBoundingClientRect();
    const tBox = target.getBoundingClientRect();
    setIndicator({ left: tBox.left - cBox.left, width: tBox.width });
  }, [tab, roomsCount, elevatorsCount]);

  return (
    <div ref={containerRef} className="px-6 pt-3 border-b border-nex-border flex gap-1 relative">
      <TabButton ref={refs.details} active={tab === 'details'} onClick={() => onChange('details')} icon={<FiHome />}>
        Details
      </TabButton>
      <TabButton ref={refs.rooms} active={tab === 'rooms'} onClick={() => onChange('rooms')} icon={<FiGrid />}>
        Rooms <Pill>{roomsCount}</Pill>
      </TabButton>
      <TabButton ref={refs.elevators} active={tab === 'elevators'} onClick={() => onChange('elevators')} icon={<FiArrowUp />}>
        Elevators <Pill>{elevatorsCount}</Pill>
      </TabButton>
      <span
        className="absolute bottom-0 h-px bg-gradient-to-r from-transparent via-nex-accent to-transparent transition-all duration-300 ease-out-expo"
        style={{ left: indicator.left, width: indicator.width, boxShadow: '0 0 12px rgba(255,255,255,0.40)' }}
      />
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1.5 px-1.5 py-px rounded-full bg-nex-elevated text-[10px] font-semibold text-nex-subtle font-mono tabular-nums">
      {children}
    </span>
  );
}

const TabButton = forwardRef<HTMLButtonElement, {
  active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode;
}>(({ active, onClick, icon, children }, ref) => (
  <button
    ref={ref}
    onClick={onClick}
    className={[
      'inline-flex items-center gap-2 px-3.5 py-2.5 text-[13px] tracking-tight transition-colors',
      active ? 'text-nex-bright font-semibold' : 'text-nex-muted hover:text-nex-text font-medium',
    ].join(' ')}
  >
    <span className={active ? 'text-nex-accent-soft' : ''}>{icon}</span> {children}
  </button>
));

/* ─── Details Tab ───────────────────────────────────────────── */
function DetailsTab({ hotel }: { hotel: Hotel }) {
  const setEntrance = () => fetchNui('updateHotel', { id: hotel.id, set_entrance: true });
  const setExit     = () => fetchNui('updateHotel', { id: hotel.id, set_exit: true });
  const teleport    = (c: any) => fetchNui('teleport', c);

  const meta = !!(hotel.blip || hotel.ped || hotel.description);

  return (
    <div className="space-y-5 max-w-3xl animate-slide-up">
      <Section title="Coordinates" subtitle="Where players enter the front desk and where they exit after checkout.">
        <div className="grid grid-cols-2 divide-x divide-nex-border">
          <CoordRow
            label="Front Desk Entrance" coords={hotel.entrance}
            icon={<FiMapPin className="w-3.5 h-3.5" />}
            primary={{ label: 'Set to my position', onClick: setEntrance }}
            secondaryClick={() => teleport(hotel.entrance)}
          />
          <CoordRow
            label="Hotel Exit" coords={hotel.exit}
            icon={<FiLogOut className="w-3.5 h-3.5" />}
            primary={{ label: 'Set to my position', onClick: setExit }}
            secondaryClick={() => teleport(hotel.exit)}
          />
        </div>
      </Section>

      {meta && (
        <Section title="Metadata" subtitle="Imported from RiP-hotels — read-only for now.">
          <div className="divide-y divide-nex-border">
            {hotel.blip && (
              <PropBlock label="Map Blip">
                <PropRow k="Sprite" v={hotel.blip.sprite} />
                <PropRow k="Color"  v={hotel.blip.color}  />
                <PropRow k="Scale"  v={hotel.blip.scale}  />
              </PropBlock>
            )}
            {hotel.ped && (
              <PropBlock label="Front-Desk Ped">
                <PropRow k="Hash" v={String(hotel.ped.hash)} />
                <PropRow k="Pos"  v={`${hotel.ped.x.toFixed(1)}, ${hotel.ped.y.toFixed(1)}, ${hotel.ped.z.toFixed(1)}`} />
              </PropBlock>
            )}
            {hotel.description && (
              <PropBlock label="Description">
                <p className="text-[12px] text-nex-subtle leading-relaxed">{hotel.description}</p>
              </PropBlock>
            )}
          </div>
        </Section>
      )}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-nex border border-nex-border bg-nex-card overflow-hidden shadow-card">
      <header className="px-4 py-2.5 border-b border-nex-border bg-nex-bg/50 flex items-baseline justify-between">
        <h3 className="nex-section-header">{title}</h3>
        {subtitle && <p className="text-[10px] text-nex-dim font-normal normal-case tracking-normal">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function PropBlock({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="px-4 py-3">
      <div className="text-[10px] font-semibold uppercase tracking-[0.08em] text-nex-muted mb-1.5">{label}</div>
      {children}
    </div>
  );
}

function PropRow({ k, v }: { k: string; v: any }) {
  return (
    <div className="flex items-center justify-between py-0.5 text-[12px]">
      <span className="text-nex-muted">{k}</span>
      <span className="text-nex-bright font-mono tabular-nums">{v}</span>
    </div>
  );
}

function CoordRow({ label, coords, icon, primary, secondaryClick }: {
  label: string;
  coords: { x: number; y: number; z: number; heading?: number };
  icon: React.ReactNode;
  primary: { label: string; onClick: () => void };
  secondaryClick: () => void;
}) {
  return (
    <div className="p-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-nex-muted">
        <span className="text-nex-bright">{icon}</span>
        {label}
      </div>
      <div className="font-mono text-[13px] text-nex-bright tabular-nums">{fmt(coords)}</div>
      <div className="flex gap-2 mt-1">
        <button onClick={primary.onClick} className="nex-btn-primary flex-1 text-[12px] py-1.5">
          {primary.label}
        </button>
        <button onClick={secondaryClick} className="nex-btn-ghost px-3 text-[12px]" title="Teleport here">
          <FiNavigation className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

/* ─── Rooms Tab ─────────────────────────────────────────────── */
function RoomsTab({ hotel, onAdd, onEdit }: { hotel: Hotel; onAdd: () => void; onEdit: (id: number) => void }) {
  const grouped = new Map<number, Room[]>();
  for (const r of hotel.rooms) {
    if (!grouped.has(r.floor_number)) grouped.set(r.floor_number, []);
    grouped.get(r.floor_number)!.push(r);
  }
  const floors = Array.from(grouped.keys()).sort((a, b) => a - b);

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="flex items-center justify-between">
        <button onClick={onAdd} className="nex-btn-primary">
          <FiPlus className="w-4 h-4" /> Add Room
        </button>
        <div className="text-[11px] text-nex-muted">
          <span className="font-mono tabular-nums text-nex-bright">{hotel.rooms.length}</span> total across <span className="font-mono tabular-nums text-nex-bright">{floors.length}</span> floor{floors.length === 1 ? '' : 's'}
        </div>
      </div>

      {floors.length === 0 && (
        <div className="rounded-nex border border-dashed border-nex-border bg-nex-card/40 p-12 text-center">
          <div className="text-sm text-nex-subtle">No rooms yet.</div>
          <div className="text-[12px] text-nex-muted mt-1">Stand at a room's outside door, then click Add Room.</div>
        </div>
      )}

      {floors.map((f) => {
        const rooms = grouped.get(f)!.sort((a, b) => a.room_number - b.room_number);
        return (
          <section key={f} className="rounded-nex border border-nex-border bg-nex-card overflow-hidden shadow-card">
            <header className="px-4 py-2.5 border-b border-nex-border bg-nex-bg/50 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white/5 border border-nex-border font-mono text-[11px] font-bold tabular-nums text-nex-bright">
                  {f}
                </span>
                <h3 className="nex-section-header">Floor {f}</h3>
              </div>
              <span className="text-[10px] text-nex-muted font-mono tabular-nums">
                {rooms.length.toString().padStart(2, '0')} rooms
              </span>
            </header>
            {/* gap-px + bg-nex-border behind = 1px hairlines between cells */}
            <div className="grid grid-cols-3 gap-px bg-nex-border">
              {rooms.map((room) => (
                <RoomCell key={room.id} room={room} onClick={() => onEdit(room.id)} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

function RoomCell({ room, onClick }: { room: Room; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="text-left bg-nex-card hover:bg-nex-elevated transition-colors p-3.5 group"
    >
      <div className="flex items-center justify-between mb-2 gap-2">
        <span className="text-[13px] font-semibold text-nex-bright tracking-tight truncate">{room.label}</span>
        <span className="text-[12px] text-nex-bright font-semibold font-mono tabular-nums">${room.price}</span>
      </div>
      <div className="font-mono text-[10px] text-nex-muted truncate mb-2.5">{fmt(room.entry)}</div>
      <div className="flex items-center gap-1.5 text-nex-dim">
        <Pip enabled={!!room.interior} icon={<FiHome    className="w-3 h-3" />} title="Interior set" />
        <Pip enabled={!!room.storage}  icon={<FiPackage className="w-3 h-3" />} title="Storage" />
        <Pip enabled={!!room.clothing} icon={<FiUser    className="w-3 h-3" />} title="Clothing" />
        <Pip enabled={!!room.safe}     icon={<FiLock    className="w-3 h-3" />} title="Safe" />
        <Pip enabled={!!room.minibar}  icon={<FiCoffee  className="w-3 h-3" />} title="Minibar" />
      </div>
    </button>
  );
}

function Pip({ enabled, icon, title }: { enabled: boolean; icon: React.ReactNode; title: string }) {
  return (
    <span
      title={title}
      className={[
        'inline-flex items-center justify-center w-5 h-5 rounded-md border transition-colors',
        enabled
          ? 'bg-white/10 text-nex-bright border-white/15'
          : 'bg-nex-elevated text-nex-dim border-nex-border',
      ].join(' ')}
    >
      {icon}
    </span>
  );
}

/* ─── Elevators Tab ─────────────────────────────────────────── */
function ElevatorsTab({ hotel, onAskConfirm, onAskPrompt }: {
  hotel: Hotel;
  onAskConfirm: AskConfirm;
  onAskPrompt: AskPrompt;
}) {
  const addElevator = () => {
    onAskPrompt('New Elevator', (name) => {
      void fetchNui('createElevator', { hotelId: hotel.id, name });
    }, {
      label: 'Name',
      defaultValue: `Elevator ${hotel.elevators.length + 1}`,
      confirmLabel: 'Create',
    });
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="flex items-center justify-between">
        <button onClick={addElevator} className="nex-btn-primary">
          <FiPlus className="w-4 h-4" /> Add Elevator
        </button>
        <div className="text-[11px] text-nex-muted">
          <span className="font-mono tabular-nums text-nex-bright">{hotel.elevators.length}</span> elevator{hotel.elevators.length === 1 ? '' : 's'}
        </div>
      </div>

      {hotel.elevators.length === 0 && (
        <div className="rounded-nex border border-dashed border-nex-border bg-nex-card/40 p-12 text-center">
          <div className="text-sm text-nex-subtle">No elevators yet.</div>
          <div className="text-[12px] text-nex-muted mt-1">
            Click Add Elevator, then add stops at each floor while standing on them.
          </div>
        </div>
      )}

      {hotel.elevators.map((elev) => (
        <ElevatorCard key={elev.id} hotel={hotel} elevator={elev} onAskConfirm={onAskConfirm} onAskPrompt={onAskPrompt} />
      ))}
    </div>
  );
}

function ElevatorCard({ hotel, elevator, onAskConfirm, onAskPrompt }: {
  hotel: Hotel;
  elevator: Elevator;
  onAskConfirm: AskConfirm;
  onAskPrompt: AskPrompt;
}) {
  const renameElevator = () => onAskPrompt('Rename Elevator', (name) => {
    if (name === elevator.name) return;
    void fetchNui('updateElevator', { hotelId: hotel.id, elevatorId: elevator.id, name });
  }, { label: 'Name', defaultValue: elevator.name, confirmLabel: 'Save' });

  const deleteElevator = () => onAskConfirm(
    'Delete Elevator',
    `Delete "${elevator.name}" and all ${elevator.stops.length} stop(s)?`,
    () => fetchNui('deleteElevator', { hotelId: hotel.id, elevatorId: elevator.id }),
    { confirmLabel: 'Delete', danger: true },
  );

  const addStop = () => onAskPrompt('Add Stop', (label) => {
    void fetchNui('createStop', { hotelId: hotel.id, elevatorId: elevator.id, label });
  }, {
    label: 'Stop label (uses your current position)',
    defaultValue: `Floor ${elevator.stops.length + 1}`,
    confirmLabel: 'Add',
  });

  return (
    <section className="rounded-nex border border-nex-border bg-nex-card overflow-hidden shadow-card">
      <header className="px-4 py-2.5 border-b border-nex-border bg-nex-bg/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white/5 border border-nex-border text-nex-bright">
            <FiArrowUp className="w-3 h-3" />
          </span>
          <h3 className="text-[12px] font-semibold text-nex-bright tracking-tight">{elevator.name}</h3>
          <span className="text-[10px] text-nex-muted font-mono tabular-nums">
            {elevator.stops.length.toString().padStart(2, '0')} stops
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={renameElevator} className="nex-btn-ghost p-1.5" title="Rename">
            <FiEdit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={deleteElevator} className="nex-btn-ghost p-1.5 hover:text-nex-danger" title="Delete elevator">
            <FiTrash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="divide-y divide-nex-border">
        {elevator.stops.length === 0 && (
          <div className="px-4 py-6 text-center text-[12px] text-nex-muted italic">
            No stops yet — click "Add Stop" while standing on the floor.
          </div>
        )}
        {elevator.stops.map((stop) => (
          <StopRow key={stop.id} hotel={hotel} elevator={elevator} stop={stop} onAskConfirm={onAskConfirm} onAskPrompt={onAskPrompt} />
        ))}
      </div>

      <footer className="px-4 py-2.5 border-t border-nex-border bg-nex-bg/30">
        <button onClick={addStop} className="nex-btn w-full text-[12px]">
          <FiPlus className="w-3.5 h-3.5" /> Add Stop (uses your current position)
        </button>
      </footer>
    </section>
  );
}

function StopRow({ hotel, elevator, stop, onAskConfirm, onAskPrompt }: {
  hotel: Hotel;
  elevator: Elevator;
  stop: ElevatorStop;
  onAskConfirm: AskConfirm;
  onAskPrompt: AskPrompt;
}) {
  const rename = () => onAskPrompt('Rename Stop', (label) => {
    if (label === stop.label) return;
    void fetchNui('updateStop', { hotelId: hotel.id, elevatorId: elevator.id, stopId: stop.id, label });
  }, { label: 'Label', defaultValue: stop.label, confirmLabel: 'Save' });
  const moveHere = () => fetchNui('updateStop', {
    hotelId: hotel.id, elevatorId: elevator.id, stopId: stop.id, set_coords: true,
  });
  const teleport = () => fetchNui('teleport', stop.coords);
  const del = () => onAskConfirm(
    'Delete Stop',
    `Remove "${stop.label}" from ${elevator.name}?`,
    () => fetchNui('deleteStop', { hotelId: hotel.id, elevatorId: elevator.id, stopId: stop.id }),
    { confirmLabel: 'Delete', danger: true },
  );

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.02]">
      <span className="font-mono text-[10px] text-nex-dim tabular-nums w-6 text-right">{stop.sort_order}</span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-nex-bright tracking-tight truncate">{stop.label}</div>
        <div className="font-mono text-[10px] text-nex-muted truncate">
          {fmt(stop.coords)}
        </div>
      </div>
      <button onClick={teleport}  className="nex-btn-ghost p-1.5" title="Teleport here"><FiNavigation className="w-3.5 h-3.5" /></button>
      <button onClick={moveHere}  className="nex-btn-ghost p-1.5" title="Move stop to my position"><FiMapPin    className="w-3.5 h-3.5" /></button>
      <button onClick={rename}    className="nex-btn-ghost p-1.5" title="Rename"><FiEdit2 className="w-3.5 h-3.5" /></button>
      <button onClick={del}       className="nex-btn-ghost p-1.5 hover:text-nex-danger" title="Delete"><FiTrash2 className="w-3.5 h-3.5" /></button>
    </div>
  );
}
