import { useEffect, useState } from 'react';
import type { Hotel, Room, Vec3, Coords } from '../types';
import { Modal } from './Modal';
import { Row } from './ui';
import { fetchNui } from '../utils/fetchNui';
import { useLocales, fmt, fmtJsx, type LocaleUi } from '../providers/LocaleProvider';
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

const fmtCoords = (c?: Vec3 | Coords | null) =>
  c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}` : null;

const COORD_FIELDS: Array<{
  field: CoordField;
  labelKey: keyof LocaleUi;
  icon: React.ReactNode;
  descKey: keyof LocaleUi;
}> = [
  { field: 'storage',  labelKey: 'pip_storage',  icon: <FiPackage className="w-3.5 h-3.5" />, descKey: 'coordf_storage_desc' },
  { field: 'clothing', labelKey: 'pip_clothing', icon: <FiUser    className="w-3.5 h-3.5" />, descKey: 'coordf_clothing_desc' },
  { field: 'safe',     labelKey: 'pip_safe',     icon: <FiLock    className="w-3.5 h-3.5" />, descKey: 'coordf_safe_desc' },
  { field: 'minibar',  labelKey: 'pip_minibar',  icon: <FiCoffee  className="w-3.5 h-3.5" />, descKey: 'coordf_minibar_desc' },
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

const formatDoor = (d: DoorRef, ui: LocaleUi): string => {
  if (typeof d === 'string') return fmt(ui.door_model, { value: d });
  if (typeof d === 'number') return fmt(ui.door_hash, { value: d });
  return fmt(ui.door_hash_at, {
    hash: String(d.hash),
    coords: `${d.x.toFixed(2)}, ${d.y.toFixed(2)}, ${d.z.toFixed(2)}`,
  });
};

const doorKind = (d: DoorRef, ui: LocaleUi): string => {
  if (typeof d === 'string') return ui.door_kind_model;
  if (typeof d === 'number') return ui.door_kind_hash;
  return ui.door_kind_captured;
};

export function RoomEditModal({ hotel, room, onClose, onSave, onAskDelete, onTeleportTo }: Props) {
  const { ui } = useLocales();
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
      ...pending,          // storage/clothing/safe/minibar (only if picked)
    });
  };

  const pendingCount = Object.keys(pending).length;
  const setCount = COORD_FIELDS.filter(({ field }) => (room as any)[field]).length;

  return (
    <Modal
      title={fmt(ui.edit_room_title, { room: room.label })}
      subtitle={fmt(ui.edit_room_sub, { hotel: hotel.name, id: room.id })}
      onClose={onClose}
      width={960}
    >
      {/* Wide two-column layout — everything on screen at once, no scrolling. */}
      <div className="grid grid-cols-[380px_1fr] gap-5 items-start">
        {/* ── Left column: details + doors ── */}
        <div className="space-y-5 min-w-0">
          <div>
            <div className="px-1 mb-2">
              <h4 className="nexdev-section-header">{ui.tab_details}</h4>
            </div>
            <div className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card">
              <div className="divide-y divide-nexdev-border">
                <Row label={ui.lbl_label}>
                  <input value={label} onChange={(e) => setLabel(e.target.value)} className="nexdev-input w-[210px]" />
                </Row>
                <Row label={ui.lbl_price}>
                  <input type="number" value={price} onChange={(e) => setPrice(+e.target.value)} className="nexdev-input w-[110px] text-center tabular-nums" />
                </Row>
                <Row label={ui.lbl_floor_num}>
                  <input type="number" value={floor} onChange={(e) => setFloor(+e.target.value)} className="nexdev-input w-[110px] text-center tabular-nums" />
                </Row>
                <Row label={ui.lbl_room_num}>
                  <input type="number" value={roomNum} onChange={(e) => setRoomNum(+e.target.value)} className="nexdev-input w-[110px] text-center tabular-nums" />
                </Row>
              </div>
            </div>
          </div>

          <div>
            <div className="flex items-baseline justify-between px-1 mb-2">
              <h4 className="nexdev-section-header">{ui.sec_doors}</h4>
              <span className="text-[13px] text-nexdev-dim font-mono tabular-nums">{fmt(ui.doors_configured, { count: doors.length })}</span>
            </div>
            <div className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card overflow-hidden">
              <div className="divide-y divide-nexdev-border">
                <div className="max-h-[132px] overflow-y-auto scrollbar-hide divide-y divide-nexdev-border">
                  {doors.length === 0 && (
                    <div className="px-3.5 py-3 text-[13px] text-nexdev-dim italic">{ui.doors_none}</div>
                  )}
                  {doors.map((d, i) => {
                    const positioned = isDoorPos(d);
                    return (
                      <div key={i} className="flex items-center gap-2.5 px-3.5 py-2 min-h-[44px]">
                        <span
                          className={[
                            'inline-flex items-center justify-center w-7 h-7 rounded-nexdev-sm border shrink-0',
                            positioned
                              ? 'bg-nexdev-active text-white border-nexdev-border-bright'
                              : 'bg-nexdev-elevated text-nexdev-subtle border-nexdev-border-light',
                          ].join(' ')}
                          title={positioned ? ui.door_title_coords : ui.door_title_prox}
                        >
                          <FiKey className="w-3.5 h-3.5" />
                        </span>
                        <div className="flex-1 min-w-0">
                          <div className="text-[13px] text-white font-mono tabular-nums truncate" title={formatDoor(d, ui)}>
                            {formatDoor(d, ui)}
                          </div>
                          <div className="text-[12px] text-nexdev-muted">{doorKind(d, ui)}</div>
                        </div>
                        <button onClick={() => removeDoor(i)} className="nexdev-btn-ghost p-1.5 hover:text-nexdev-danger shrink-0" title={ui.keys_remove}>
                          <FiTrash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
                <div className="p-2.5 space-y-1.5">
                  <input
                    value={manualDoor}
                    onChange={(e) => setManualDoor(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addManualDoor()}
                    placeholder={ui.ph_door_model}
                    className="nexdev-input font-mono text-[14px]"
                  />
                  <div className="flex gap-1.5">
                    <button onClick={addManualDoor} disabled={!manualDoor.trim()} className="nexdev-btn flex-1 h-10 text-[13px]">
                      <FiPlus className="w-3.5 h-3.5" /> {ui.btn_add}
                    </button>
                    <button onClick={pickDoor} disabled={pickingDoor} className="nexdev-btn-primary flex-1 h-10 text-[13px]">
                      <FiCrosshair className="w-3.5 h-3.5" />
                      {pickingDoor ? ui.btn_aiming : ui.btn_pick_ingame}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <p className="text-[13px] text-nexdev-muted mt-2 px-1 leading-relaxed">{ui.doors_help}</p>
          </div>
        </div>

        {/* ── Right column: world coordinates ── */}
        <div className="min-w-0">
          <div className="flex items-baseline justify-between px-1 mb-2">
            <h4 className="nexdev-section-header">{ui.sec_world_coords}</h4>
            <span className="text-[13px] text-nexdev-dim font-mono tabular-nums">
              {fmt(ui.coords_set_count, { set: setCount, total: COORD_FIELDS.length })}
              {pendingCount > 0 && (
                <span className="ml-2 text-white">{fmt(ui.coords_pending, { count: pendingCount })}</span>
              )}
            </span>
          </div>

          <div className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card overflow-hidden divide-y divide-nexdev-border">
            {COORD_FIELDS.map(({ field, labelKey, icon, descKey }) => {
              const saved = (room as any)[field] as Coords | Vec3 | undefined;
              const pendingCoord = pending[field];
              return (
                <CoordRow
                  key={field}
                  label={ui[labelKey]} desc={ui[descKey]}
                  icon={icon}
                  saved={saved}
                  pending={pendingCoord}
                  picking={pickingField === field}
                  disabled={pickingField !== null && pickingField !== field}
                  onPick={() => pickCoord(field, ui[labelKey])}
                  onClearPending={() => clearPending(field)}
                  onTeleport={() => {
                    const target = pendingCoord ?? saved;
                    if (target) onTeleportTo({ ...target, heading: (target as any).heading ?? 0 });
                  }}
                />
              );
            })}
          </div>

          <p className="text-[13px] text-nexdev-muted mt-2 px-1 leading-relaxed">
            {fmtJsx(ui.coords_help, {
              pick: <span className="text-white">{ui.btn_pick}</span>,
              key_e: <span className="text-white">{ui.key_e}</span>,
              key_back: <span className="text-white">{ui.key_backspace}</span>,
              tp: <FiNavigation className="inline w-3 h-3 mx-0.5 -mt-0.5" />,
            })}
          </p>
        </div>
      </div>

      {/* ─── Footer strip ──────────────────────────────────── */}
      <div className="flex justify-between gap-2 -mx-5 -mb-5 mt-5 px-5 py-3.5 border-t border-nexdev-border bg-nexdev-bg">
        <button className="nexdev-btn-danger" onClick={onAskDelete} disabled={busy}>
          <FiTrash2 className="w-3.5 h-3.5" /> {ui.btn_delete}
        </button>
        <div className="flex gap-2">
          <button className="nexdev-btn" onClick={onClose}>{ui.btn_cancel}</button>
          <button className="nexdev-btn-primary" onClick={save} disabled={busy}>
            {ui.btn_save_changes}{pendingCount > 0 && ` (${pendingCount})`}
          </button>
        </div>
      </div>
    </Modal>
  );
}

/* Compact coordinate row — two-line info block with the actions inline, so
   four of these stack to roughly the height of the details card. */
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
  const { ui } = useLocales();
  const has = !!saved;
  const hasPending = !!pending;

  return (
    <div
      className={[
        'flex items-center gap-3 px-3.5 py-2 min-h-[60px] transition-colors',
        hasPending ? 'bg-nexdev-hover' : '',
      ].join(' ')}
    >
      <span className={[
        'inline-flex items-center justify-center w-9 h-9 rounded-nexdev-sm border transition-colors shrink-0',
        hasPending
          ? 'bg-white text-accent-fg border-white'
          : has
            ? 'bg-nexdev-active text-white border-nexdev-border-bright'
            : 'bg-nexdev-elevated text-nexdev-dim border-nexdev-border-light',
      ].join(' ')}>
        {icon}
      </span>

      <div className="flex-1 min-w-0" title={desc}>
        <div className="flex items-center gap-2">
          <span className="text-[14px] text-white font-medium tracking-tight">{label}</span>
          {hasPending && (
            <>
              <span className="text-[11px] text-accent-fg bg-white px-1.5 py-px rounded font-bold">
                {ui.coord_pending_badge}
              </span>
              <button
                type="button"
                onClick={onClearPending}
                className="text-[12px] text-nexdev-muted hover:text-nexdev-danger inline-flex items-center gap-0.5"
                title={ui.coord_discard_title}
              >
                <FiX className="w-3 h-3" /> {ui.coord_discard}
              </button>
            </>
          )}
        </div>
        <div className={`font-mono text-[13px] tabular-nums truncate ${
          hasPending ? 'text-white' : has ? 'text-nexdev-subtle' : 'text-nexdev-dim italic'
        }`}>
          {fmtCoords(pending ?? saved) ?? ui.coord_not_set}
        </div>
      </div>

      <button
        type="button"
        onClick={onTeleport}
        disabled={!has && !hasPending}
        className="w-9 h-9 rounded-nexdev border border-nexdev-border-light bg-nexdev-elevated hover:bg-nexdev-active flex items-center justify-center text-nexdev-subtle hover:text-white transition-colors shrink-0 disabled:opacity-30 disabled:pointer-events-none"
        title={hasPending ? ui.coord_tp_pending : ui.coord_tp_saved}
      >
        <FiNavigation className="w-3.5 h-3.5" />
      </button>

      <button
        type="button"
        onClick={onPick}
        disabled={picking || disabled}
        className={[
          'shrink-0 inline-flex items-center gap-1.5 h-9 px-3 rounded-nexdev text-[13px] font-medium border transition-colors',
          picking
            ? 'bg-white text-accent-fg border-white animate-pulse'
            : 'bg-nexdev-elevated hover:bg-nexdev-active text-nexdev-text hover:text-white border-nexdev-border-light disabled:opacity-30 disabled:cursor-not-allowed',
        ].join(' ')}
        title={ui.btn_pick_title}
      >
        <FiCrosshair className="w-3 h-3" />
        {picking ? ui.btn_picking : ui.btn_pick}
      </button>
    </div>
  );
}
