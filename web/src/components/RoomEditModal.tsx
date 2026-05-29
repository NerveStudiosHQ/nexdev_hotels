import { useEffect, useState } from 'react';
import type { Hotel, Room, Vec3, Coords } from '../types';
import { Modal } from './Modal';
import { fetchNui } from '../utils/fetchNui';
import {
  FiNavigation, FiTrash2,
  FiPackage, FiUser, FiLock, FiCoffee, FiKey, FiCrosshair, FiPlus, FiX,
} from 'react-icons/fi';

interface Props {
  hotel: Hotel;
  room: Room;
  onClose: () => void;
  onSave: (patch: Record<string, any>) => Promise<void>;
  onAskDelete: () => void;
  onTeleportTo: (coords: { x: number; y: number; z: number; heading?: number }) => void;
}

type CoordField = 'storage' | 'clothing' | 'safe' | 'minibar';

const fmt = (c?: Vec3 | Coords | null) =>
  c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}` : '— not set —';

const COORD_FIELDS: Array<{
  field: CoordField;
  label: string;
  icon: React.ReactNode;
  desc: string;
}> = [
  { field: 'storage',  label: 'Storage',  icon: <FiPackage className="w-3.5 h-3.5" />, desc: 'ox_inventory stash zone' },
  { field: 'clothing', label: 'Clothing', icon: <FiUser    className="w-3.5 h-3.5" />, desc: 'Wardrobe (illenium-appearance)' },
  { field: 'safe',     label: 'Safe',     icon: <FiLock    className="w-3.5 h-3.5" />, desc: 'Separate stash zone' },
  { field: 'minibar',  label: 'Minibar',  icon: <FiCoffee  className="w-3.5 h-3.5" />, desc: 'Minibar interaction point' },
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

  // Doors: array of model names (strings) and/or hash numbers and/or {hash,x,y,z} captures
  const [doors, setDoors] = useState<DoorRef[]>(normalizeDoors(room.door_object));
  const [manualDoor, setManualDoor] = useState('');
  const [pickingDoor, setPickingDoor] = useState(false);

  // Pending coord captures from the in-world picker. Cleared whenever fresh
  // server data lands for this room (after a successful save).
  const [pending, setPending] = useState<Partial<Record<CoordField, Coords>>>({});
  const [pickingField, setPickingField] = useState<CoordField | null>(null);

  // Re-sync local state whenever the room prop changes (server pushed an update,
  // or the admin opened a different room). Without this, edits on one room can
  // leak across to the next one opened in the same modal lifetime.
  useEffect(() => {
    setLabel(room.label);
    setPrice(room.price);
    setFloor(room.floor_number);
    setRoomNum(room.room_number);
    setDoors(normalizeDoors(room.door_object));
    setPending({});
  }, [room.id, room.label, room.price, room.floor_number, room.room_number,
      room.door_object, room.storage, room.clothing, room.safe, room.minibar]);

  const addManualDoor = () => {
    const v = manualDoor.trim();
    if (!v) return;
    setDoors([...doors, v]);
    setManualDoor('');
  };

  const pickDoor = async () => {
    if (pickingDoor) return;
    setPickingDoor(true);
    try {
      const res = await fetchNui<{ ok: boolean; door?: DoorPos }>('pickDoor');
      if (res?.ok && isDoorPos(res.door)) {
        setDoors((prev) => [...prev, res.door!]);
      }
    } finally {
      setPickingDoor(false);
    }
  };

  const removeDoor = (idx: number) => {
    setDoors(doors.filter((_, i) => i !== idx));
  };

  const pickCoord = async (field: CoordField, label: string) => {
    if (pickingField) return;
    setPickingField(field);
    try {
      const res = await fetchNui<{ ok: boolean; coord?: Coords }>('pickCoord', { label });
      if (res?.ok && res.coord) {
        setPending((prev) => ({ ...prev, [field]: res.coord! }));
      }
    } finally {
      setPickingField(null);
    }
  };

  const clearPending = (field: CoordField) => {
    setPending((prev) => {
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const save = async () => {
    if (busy) return;
    setBusy(true);
    await onSave({
      label, price,
      floor_number: floor, room_number: roomNum,
      door_object: doors,  // empty array clears, otherwise overwrites
      ...pending,          // entry/interior/storage/clothing/safe/minibar (only if picked)
    });
  };

  const pendingCount = Object.keys(pending).length;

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
          {pendingCount > 0 && (
            <span className="ml-2 text-nex-bright">· {pendingCount} pending</span>
          )}
        </span>
      </div>
      <p className="text-[11px] text-nex-muted mb-3 leading-relaxed">
        Click <span className="text-nex-bright">Pick</span> to release the cursor and walk to the spot in-game,
        then press <span className="text-nex-bright">E</span> to capture or <span className="text-nex-bright">BACKSPACE</span> to cancel.
        Use <FiNavigation className="inline w-3 h-3 mx-0.5 -mt-0.5" /> to teleport to an existing coord for visual checks.
      </p>

      <div className="rounded-nex border border-nex-border bg-nex-card overflow-hidden divide-y divide-nex-border mb-6 shadow-card">
        {COORD_FIELDS.map(({ field, label: l, icon, desc }) => {
          const saved = (room as any)[field] as Coords | Vec3 | undefined;
          const pendingCoord = pending[field];
          return (
            <CoordRow
              key={field}
              label={l} desc={desc}
              icon={icon}
              saved={saved}
              pending={pendingCoord}
              picking={pickingField === field}
              disabled={pickingField !== null && pickingField !== field}
              onPick={() => pickCoord(field, l)}
              onClearPending={() => clearPending(field)}
              onTeleport={() => {
                const target = pendingCoord ?? saved;
                if (target) onTeleportTo({ ...target, heading: (target as any).heading ?? 0 });
              }}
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
          placeholder="Door model name (e.g. v_ilev_hd_door)"
          className="nex-input flex-1 font-mono text-[12px]"
        />
        <button onClick={addManualDoor} disabled={!manualDoor.trim()} className="nex-btn">
          <FiPlus className="w-3.5 h-3.5" /> Add
        </button>
        <button onClick={pickDoor} disabled={pickingDoor} className="nex-btn-primary">
          <FiCrosshair className="w-3.5 h-3.5" />
          {pickingDoor ? 'Aiming…' : 'Pick in-game'}
        </button>
      </div>

      <div className="flex justify-between gap-2 -mx-5 px-5 pt-4 border-t border-nex-border">
        <button className="nex-btn-danger" onClick={onAskDelete} disabled={busy}>
          <FiTrash2 className="w-3.5 h-3.5" /> Delete
        </button>
        <div className="flex gap-2">
          <button className="nex-btn" onClick={onClose}>Cancel</button>
          <button className="nex-btn-primary" onClick={save} disabled={busy}>
            Save Changes{pendingCount > 0 && ` (${pendingCount})`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

function CoordRow({
  label, desc, icon, saved, pending, picking, disabled,
  onPick, onClearPending, onTeleport,
}: {
  label: string;
  desc: string;
  icon: React.ReactNode;
  saved?: Vec3 | Coords | null;
  pending?: Coords;
  picking: boolean;
  disabled: boolean;
  onPick: () => void;
  onClearPending: () => void;
  onTeleport: () => void;
}) {
  const has = !!saved;
  const hasPending = !!pending;

  return (
    <div
      className={[
        'flex items-center gap-3 px-3.5 py-2.5 transition-colors',
        hasPending ? 'bg-white/[0.06]' : '',
      ].join(' ')}
    >
      <span className={[
        'inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors shrink-0',
        hasPending
          ? 'bg-white text-accent-fg border-white'
          : has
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
        <div className="flex items-baseline gap-2 flex-wrap">
          <span className={`font-mono text-[11px] tabular-nums truncate ${has ? 'text-nex-subtle' : 'text-nex-dim italic'}`}>
            {fmt(saved)}
          </span>
          {hasPending && (
            <>
              <span className="text-[10px] text-nex-muted">→</span>
              <span className="font-mono text-[11px] tabular-nums text-nex-bright">
                {fmt(pending)}
              </span>
              <span className="text-[9px] uppercase tracking-wider text-accent-fg bg-white px-1.5 py-px rounded font-bold">
                pending save
              </span>
              <button
                type="button"
                onClick={onClearPending}
                className="text-[10px] text-nex-muted hover:text-nex-danger inline-flex items-center gap-0.5"
                title="Discard this pending pick"
              >
                <FiX className="w-3 h-3" /> discard
              </button>
            </>
          )}
        </div>
      </div>

      <button
        type="button"
        onClick={onTeleport}
        disabled={!has && !hasPending}
        className="nex-btn-ghost p-1.5 disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
        title={hasPending ? 'Teleport to pending coord' : 'Teleport to saved coord'}
      >
        <FiNavigation className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={onPick}
        disabled={picking || disabled}
        className={[
          'shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors',
          picking
            ? 'bg-white text-accent-fg border-white animate-pulse'
            : 'bg-white/5 hover:bg-white/15 text-nex-bright border-white/15 disabled:opacity-30 disabled:cursor-not-allowed',
        ].join(' ')}
        title="Walk to position in-game, press E to capture"
      >
        <FiCrosshair className="w-3 h-3" />
        {picking ? 'Walk + press E…' : 'Pick'}
      </button>
    </div>
  );
}
