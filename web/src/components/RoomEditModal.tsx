import { useEffect, useState } from 'react';
import type { Hotel, Room, Vec3, Coords } from '../types';
import { Modal } from './Modal';
import { fetchNui } from '../utils/fetchNui';
import {
  FiNavigation, FiTrash2, FiMapPin, FiHome,
  FiPackage, FiUser, FiLock, FiCoffee, FiKey, FiCrosshair, FiPlus,
} from 'react-icons/fi';

interface Props {
  hotel: Hotel;
  room: Room;
  onClose: () => void;
  onSave: (patch: Record<string, any>) => Promise<void>;
  onAskDelete: () => void;
  onTeleportTo: (coords: { x: number; y: number; z: number; heading?: number }) => void;
}

const fmt = (c?: Vec3 | Coords | null) =>
  c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}` : '— not set —';

const COORD_FIELDS: Array<{
  key: 'set_entry' | 'set_interior' | 'set_storage' | 'set_clothing' | 'set_safe' | 'set_minibar';
  label: string;
  field: 'entry' | 'interior' | 'storage' | 'clothing' | 'safe' | 'minibar';
  icon: React.ReactNode;
  desc: string;
}> = [
  { key: 'set_entry',    label: 'Outside Entry',  field: 'entry',    icon: <FiMapPin  className="w-3.5 h-3.5" />, desc: 'Where the [E] Enter prompt shows' },
  { key: 'set_interior', label: 'Interior Spawn', field: 'interior', icon: <FiHome    className="w-3.5 h-3.5" />, desc: 'Player teleports here on entry' },
  { key: 'set_storage',  label: 'Storage',        field: 'storage',  icon: <FiPackage className="w-3.5 h-3.5" />, desc: 'ox_inventory stash zone' },
  { key: 'set_clothing', label: 'Clothing',       field: 'clothing', icon: <FiUser    className="w-3.5 h-3.5" />, desc: 'Wardrobe (illenium-appearance)' },
  { key: 'set_safe',     label: 'Safe',           field: 'safe',     icon: <FiLock    className="w-3.5 h-3.5" />, desc: 'Separate stash zone' },
  { key: 'set_minibar',  label: 'Minibar',        field: 'minibar',  icon: <FiCoffee  className="w-3.5 h-3.5" />, desc: 'Minibar interaction point' },
];

type DoorPos = { hash: number | string; x: number; y: number; z: number };
type DoorRef = string | number | DoorPos;

const isDoorPos = (d: any): d is DoorPos =>
  d && typeof d === 'object' && typeof d.x === 'number' && typeof d.y === 'number' && typeof d.z === 'number';

const normalizeDoors = (raw: any): DoorRef[] => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.filter((x) => x !== null && x !== undefined);
  return [raw];
};

const formatDoor = (d: DoorRef): string => {
  if (typeof d === 'string') return `Model: ${d}`;
  if (typeof d === 'number') return `Hash: ${d}`;
  return `Hash: ${d.hash}  @  ${d.x.toFixed(2)}, ${d.y.toFixed(2)}, ${d.z.toFixed(2)}`;
};

const doorKind = (d: DoorRef): string => {
  if (typeof d === 'string') return 'Model name (proximity-located)';
  if (typeof d === 'number') return 'Hash (proximity-located)';
  return 'Captured prop — exact coords';
};

export function RoomEditModal({ hotel, room, onClose, onSave, onAskDelete, onTeleportTo }: Props) {
  const [label, setLabel] = useState(room.label);
  const [price, setPrice] = useState(room.price);
  const [floor, setFloor] = useState(room.floor_number);
  const [roomNum, setRoomNum] = useState(room.room_number);
  const [busy, setBusy] = useState(false);

  // Doors: array of model names (strings) and/or hash numbers
  const [doors, setDoors] = useState<DoorRef[]>(normalizeDoors(room.door_object));
  const [manualDoor, setManualDoor] = useState('');
  const [picking, setPicking] = useState(false);

  // Re-sync from server data when the room prop changes
  useEffect(() => {
    setDoors(normalizeDoors(room.door_object));
  }, [room.door_object]);

  const [flags, setFlags] = useState({
    set_entry: false, set_interior: false, set_storage: false,
    set_clothing: false, set_safe: false, set_minibar: false,
  });
  const toggle = (k: keyof typeof flags) => setFlags({ ...flags, [k]: !flags[k] });

  const addManualDoor = () => {
    const v = manualDoor.trim();
    if (!v) return;
    setDoors([...doors, v]);
    setManualDoor('');
  };

  const pickDoor = async () => {
    if (picking) return;
    setPicking(true);
    try {
      const res = await fetchNui<{ ok: boolean; door?: DoorPos }>('pickDoor');
      if (res?.ok && isDoorPos(res.door)) {
        setDoors((prev) => [...prev, res.door!]);
      }
    } finally {
      setPicking(false);
    }
  };

  const removeDoor = (idx: number) => {
    setDoors(doors.filter((_, i) => i !== idx));
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    await onSave({
      label, price,
      floor_number: floor, room_number: roomNum,
      door_object: doors,  // empty array clears, otherwise overwrites
      ...flags,
    });
  };

  return (
    <Modal
      title={`Edit "${room.label}"`}
      subtitle={`Hotel ${hotel.name}  ·  Room ID #${room.id}`}
      onClose={onClose}
      width={640}
    >
      <div className="grid grid-cols-2 gap-4 mb-6">
        <div>
          <label className="nex-label">Label</label>
          <input value={label} onChange={(e) => setLabel(e.target.value)} className="nex-input" />
        </div>
        <div>
          <label className="nex-label">Price ($)</label>
          <input type="number" value={price} onChange={(e) => setPrice(+e.target.value)} className="nex-input tabular-nums" />
        </div>
        <div>
          <label className="nex-label">Floor #</label>
          <input type="number" value={floor} onChange={(e) => setFloor(+e.target.value)} className="nex-input tabular-nums" />
        </div>
        <div>
          <label className="nex-label">Room #</label>
          <input type="number" value={roomNum} onChange={(e) => setRoomNum(+e.target.value)} className="nex-input tabular-nums" />
        </div>
      </div>

      <div className="flex items-baseline justify-between mb-2">
        <h4 className="nex-section-header">World Coordinates</h4>
        <span className="text-[10px] text-nex-dim font-mono tabular-nums">
          {COORD_FIELDS.filter(({ field }) => (room as any)[field]).length} / {COORD_FIELDS.length} set
        </span>
      </div>
      <p className="text-[11px] text-nex-muted mb-3 leading-relaxed">
        Tick a coord to overwrite it with your <span className="text-nex-bright">current player position</span> when you save.
        Use <FiNavigation className="inline w-3 h-3 mx-0.5 -mt-0.5" /> to teleport for a quick visual check.
      </p>

      <div className="rounded-nex border border-nex-border bg-nex-card overflow-hidden divide-y divide-nex-border mb-6 shadow-card">
        {COORD_FIELDS.map(({ key, label: l, field, icon, desc }) => {
          const coords = (room as any)[field];
          return (
            <CoordRow
              key={key}
              label={l} desc={desc}
              icon={icon}
              coords={coords}
              checked={flags[key]}
              onToggle={() => toggle(key)}
              onTeleport={coords ? () => onTeleportTo({ ...coords, heading: (coords as any).heading ?? 0 }) : undefined}
            />
          );
        })}
      </div>

      {/* ─── Doors ─────────────────────────────────────────── */}
      <div className="flex items-baseline justify-between mb-2">
        <h4 className="nex-section-header">Doors</h4>
        <span className="text-[10px] text-nex-dim font-mono tabular-nums">{doors.length} configured</span>
      </div>
      <p className="text-[11px] text-nex-muted mb-3 leading-relaxed">
        Door props that auto-lock when this room is rented. Add multiple for double-doors.
        Use the picker to capture by aiming at a door in-game.
      </p>

      <div className="rounded-nex border border-nex-border bg-nex-card overflow-hidden divide-y divide-nex-border mb-3 shadow-card">
        {doors.length === 0 && (
          <div className="px-3.5 py-3 text-[12px] text-nex-dim italic">No doors configured.</div>
        )}
        {doors.map((d, i) => {
          const positioned = isDoorPos(d);
          return (
            <div key={i} className="flex items-center gap-3 px-3.5 py-2.5">
              <span
                className={[
                  'inline-flex items-center justify-center w-7 h-7 rounded-md border',
                  positioned
                    ? 'bg-white/15 text-nex-bright border-white/25'
                    : 'bg-white/5 text-nex-subtle border-nex-border',
                ].join(' ')}
                title={positioned ? 'Coords-based — handles double-doors reliably' : 'Proximity-located — picks closest match'}
              >
                <FiKey className="w-3.5 h-3.5" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="text-[12px] text-nex-bright font-mono tabular-nums truncate">
                  {formatDoor(d)}
                </div>
                <div className="text-[10px] text-nex-muted">{doorKind(d)}</div>
              </div>
              <button onClick={() => removeDoor(i)} className="nex-btn-ghost p-1.5 hover:text-nex-danger" title="Remove">
                <FiTrash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="flex gap-2 mb-6">
        <input
          value={manualDoor}
          onChange={(e) => setManualDoor(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && addManualDoor()}
          placeholder="Door model name (e.g. johanni_opium_door01)"
          className="nex-input flex-1 font-mono text-[12px]"
        />
        <button onClick={addManualDoor} disabled={!manualDoor.trim()} className="nex-btn">
          <FiPlus className="w-3.5 h-3.5" /> Add
        </button>
        <button onClick={pickDoor} disabled={picking} className="nex-btn-primary">
          <FiCrosshair className="w-3.5 h-3.5" />
          {picking ? 'Aiming…' : 'Pick in-game'}
        </button>
      </div>

      <div className="flex justify-between gap-2 -mx-5 px-5 pt-4 border-t border-nex-border">
        <button className="nex-btn-danger" onClick={onAskDelete} disabled={busy}>
          <FiTrash2 className="w-3.5 h-3.5" /> Delete
        </button>
        <div className="flex gap-2">
          <button className="nex-btn" onClick={onClose}>Cancel</button>
          <button className="nex-btn-primary" onClick={save} disabled={busy}>Save Changes</button>
        </div>
      </div>
    </Modal>
  );
}

function CoordRow({ label, desc, icon, coords, checked, onToggle, onTeleport }: {
  label: string;
  desc: string;
  icon: React.ReactNode;
  coords?: Vec3 | Coords | null;
  checked: boolean;
  onToggle: () => void;
  onTeleport?: () => void;
}) {
  const has = !!coords;
  return (
    <label
      className={[
        'flex items-center gap-3 px-3.5 py-2.5 transition-colors cursor-pointer',
        checked ? 'bg-white/5' : 'hover:bg-white/[0.02]',
      ].join(' ')}
    >
      <input type="checkbox" checked={checked} onChange={onToggle} />

      <span className={[
        'inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors',
        has
          ? 'bg-white/10 text-nex-bright border-white/15'
          : 'bg-nex-elevated text-nex-dim border-nex-border',
      ].join(' ')}>
        {icon}
      </span>

      <div className="flex-1 min-w-0">
        <div className="flex items-baseline gap-2">
          <span className="text-[13px] text-nex-bright font-medium tracking-tight">{label}</span>
          <span className="text-[10px] text-nex-muted truncate">{desc}</span>
        </div>
        <div className={`font-mono text-[11px] tabular-nums truncate ${has ? 'text-nex-subtle' : 'text-nex-dim italic'}`}>
          {fmt(coords)}
        </div>
      </div>

      {onTeleport && (
        <button
          type="button"
          onClick={(e) => { e.preventDefault(); onTeleport(); }}
          className="nex-btn-ghost p-1.5"
          title="Teleport here"
        >
          <FiNavigation className="w-3.5 h-3.5" />
        </button>
      )}
    </label>
  );
}
