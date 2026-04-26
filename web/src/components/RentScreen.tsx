import { useEffect, useMemo, useState } from 'react';
import type { Hotel, Room } from '../types';
import { fetchNui } from '../utils/fetchNui';
import {
  FiX, FiHome, FiLock, FiCheck, FiPackage, FiUser, FiCoffee,
  FiChevronLeft, FiChevronRight, FiLogOut, FiPlus, FiMinus, FiClock,
} from 'react-icons/fi';

interface Props {
  hotel: Hotel;
  occupancy: Record<number, boolean>;
  rental: { hotelId: number; roomId: number; expiresAt?: number | null } | null;
  onClose: () => void;
  onAskConfirm: (
    title: string, message: string, onConfirm: () => void,
    opts?: { confirmLabel?: string; danger?: boolean },
  ) => void;
}

const MIN_DAYS = 1;
const MAX_DAYS = 30;

export function RentScreen({ hotel, occupancy, rental, onClose, onAskConfirm }: Props) {
  const grouped = useMemo(() => {
    const m = new Map<number, Room[]>();
    for (const r of hotel.rooms) {
      if (!m.has(r.floor_number)) m.set(r.floor_number, []);
      m.get(r.floor_number)!.push(r);
    }
    for (const list of m.values()) list.sort((a, b) => a.room_number - b.room_number);
    return m;
  }, [hotel]);
  const floors = useMemo(() => Array.from(grouped.keys()).sort((a, b) => a - b), [grouped]);

  const firstAvailableFloor = useMemo(() => {
    for (const f of floors) if (grouped.get(f)!.some((r) => !occupancy[r.id])) return f;
    return floors[0] ?? 1;
  }, [floors, grouped, occupancy]);

  const [activeFloor, setActiveFloor] = useState(firstAvailableFloor);
  const [hideOccupied, setHideOccupied] = useState(false);

  // Modals
  const [rentingRoom, setRentingRoom] = useState<Room | null>(null);
  const [showExtend, setShowExtend] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (rentingRoom) setRentingRoom(null);
        else if (showExtend) setShowExtend(false);
        else onClose();
        return;
      }
      if (rentingRoom || showExtend) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const idx = floors.indexOf(activeFloor);
        if (idx === -1) return;
        const next = e.key === 'ArrowLeft' ? Math.max(0, idx - 1) : Math.min(floors.length - 1, idx + 1);
        setActiveFloor(floors[next]);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose, floors, activeFloor, rentingRoom, showExtend]);

  const totalRooms     = hotel.rooms.length;
  const occupiedCount  = hotel.rooms.filter((r) => occupancy[r.id]).length;
  const availableCount = totalRooms - occupiedCount;
  const minPrice = totalRooms > 0 ? hotel.rooms.reduce((m, r) => Math.min(m, r.price || Infinity), Infinity) : 0;
  const maxPrice = hotel.rooms.reduce((m, r) => Math.max(m, r.price || 0), 0);

  const myCurrentRoom = rental && rental.hotelId === hotel.id
    ? hotel.rooms.find((r) => r.id === rental.roomId) ?? null
    : null;

  const visibleRooms = useMemo(() => {
    const list = grouped.get(activeFloor) ?? [];
    return hideOccupied ? list.filter((r) => !occupancy[r.id]) : list;
  }, [grouped, activeFloor, hideOccupied, occupancy]);

  const stepFloor = (dir: -1 | 1) => {
    const idx = floors.indexOf(activeFloor);
    if (idx === -1) return;
    const next = Math.max(0, Math.min(floors.length - 1, idx + dir));
    setActiveFloor(floors[next]);
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center animate-fade-in">
      <div className="absolute inset-0 bg-gradient-to-br from-black/92 via-black/88 to-black/95" onClick={onClose} />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 900px 700px at 50% 28%, rgba(255,255,255,0.06), transparent 65%),' +
            'radial-gradient(ellipse 600px 500px at 80% 90%, rgba(255,255,255,0.03), transparent 60%)',
        }}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 100% 100% at 50% 50%, transparent 50%, rgba(0,0,0,0.45) 100%)' }}
      />

      <div className="relative w-[1080px] h-[720px] flex flex-col bg-gradient-panel rounded-nex-lg shadow-panel overflow-hidden animate-scale-in">
        <span className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-nex-accent/55 to-transparent pointer-events-none" />

        <header className="px-5 py-3.5 border-b border-nex-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-nex bg-gradient-accent flex items-center justify-center shadow-glow-accent flex-shrink-0">
              <FiHome className="w-4 h-4 text-nex-bg" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-nex-bright tracking-tight truncate">{hotel.name}</h2>
              <div className="text-[10px] text-nex-muted mt-0.5 flex items-center gap-2">
                <span><span className="text-nex-bright font-mono tabular-nums">{availableCount}</span> available</span>
                <span className="w-0.5 h-0.5 rounded-full bg-nex-dim" />
                <span><span className="text-nex-bright font-mono tabular-nums">{occupiedCount}</span> occupied</span>
                {minPrice !== Infinity && (
                  <>
                    <span className="w-0.5 h-0.5 rounded-full bg-nex-dim" />
                    <span>
                      {minPrice === maxPrice
                        ? <>price <span className="text-nex-bright font-mono">${minPrice.toLocaleString()}</span>/night</>
                        : <>from <span className="text-nex-bright font-mono">${minPrice.toLocaleString()}</span>/night</>}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button onClick={onClose} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>

        {/* Active rental banner */}
        {myCurrentRoom && (
          <RentalBanner
            room={myCurrentRoom}
            expiresAt={rental?.expiresAt ?? null}
            onExtend={() => setShowExtend(true)}
            onCheckout={() => {
              onAskConfirm(
                'Check Out',
                `Check out of ${myCurrentRoom.label}? You'll lose access to this room and the remaining time.`,
                () => { void fetchNui('rentCheckout'); },
                { confirmLabel: 'Check Out', danger: true },
              );
            }}
          />
        )}

        {/* Floor pills */}
        {floors.length > 0 && (
          <div className="px-5 py-2.5 border-b border-nex-border bg-nex-bg/40 flex items-center gap-2">
            <button onClick={() => stepFloor(-1)} disabled={floors.indexOf(activeFloor) === 0}
              className="nex-btn-ghost p-1.5 disabled:opacity-30">
              <FiChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 flex items-center gap-1 overflow-x-auto">
              {floors.map((f) => {
                const list = grouped.get(f)!;
                const avail = list.filter((r) => !occupancy[r.id]).length;
                const active = f === activeFloor;
                return (
                  <button key={f} onClick={() => setActiveFloor(f)}
                    className={[
                      'flex-shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-semibold transition-all',
                      active
                        ? 'bg-white text-nex-bg shadow-[0_0_0_1px_rgba(255,255,255,0.30),0_4px_10px_-2px_rgba(255,255,255,0.18)]'
                        : 'bg-nex-elevated text-nex-text border border-nex-border hover:bg-nex-hover hover:border-nex-border-light',
                    ].join(' ')}>
                    <span>Floor {f}</span>
                    <span className={[
                      'font-mono tabular-nums text-[10px] px-1.5 py-px rounded',
                      active ? 'bg-black/15 text-nex-bg' : avail === 0 ? 'bg-nex-danger-dim text-nex-danger' : 'bg-white/10 text-nex-bright',
                    ].join(' ')}>{avail}/{list.length}</span>
                  </button>
                );
              })}
            </div>
            <button onClick={() => stepFloor(1)} disabled={floors.indexOf(activeFloor) === floors.length - 1}
              className="nex-btn-ghost p-1.5 disabled:opacity-30">
              <FiChevronRight className="w-3.5 h-3.5" />
            </button>
            <span className="w-px h-4 bg-nex-border mx-1" />
            <label className="inline-flex items-center gap-1.5 text-[11px] text-nex-text cursor-pointer flex-shrink-0">
              <input type="checkbox" checked={hideOccupied} onChange={(e) => setHideOccupied(e.target.checked)} />
              <span>Hide occupied</span>
            </label>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4 animate-fade-in" key={activeFloor}>
          {totalRooms === 0 && <EmptyState title="No rooms available" subtitle="This hotel hasn't been set up yet." />}
          {totalRooms > 0 && visibleRooms.length === 0 && (
            <EmptyState title="No matches" subtitle="Try unchecking 'Hide occupied' or pick another floor." />
          )}
          {visibleRooms.length > 0 && (
            <div className="grid grid-cols-5 gap-2.5">
              {visibleRooms.map((room) => (
                <RoomTile key={room.id} room={room}
                  taken={!!occupancy[room.id]}
                  blocked={!!rental}
                  onRent={() => setRentingRoom(room)} />
              ))}
            </div>
          )}
        </div>

        <footer className="px-5 py-2.5 border-t border-nex-border bg-nex-bg/40 flex items-center justify-between text-[10px] text-nex-muted">
          <div className="flex items-center gap-3">
            <span><span className="font-mono bg-nex-elevated px-1.5 py-0.5 rounded text-nex-text">←</span> <span className="font-mono bg-nex-elevated px-1.5 py-0.5 rounded text-nex-text">→</span> floor</span>
            <span><span className="font-mono bg-nex-elevated px-1.5 py-0.5 rounded text-nex-text">Esc</span> close</span>
          </div>
          <div>Click any room to rent</div>
        </footer>

        {rentingRoom && (
          <DaysPickerModal
            title={`Rent ${rentingRoom.label}`}
            subtitle={`$${rentingRoom.price.toLocaleString()} per night`}
            pricePerNight={rentingRoom.price}
            confirmLabel="Rent"
            onCancel={() => setRentingRoom(null)}
            onConfirm={(days) => {
              void fetchNui('rentRoom', { hotelId: hotel.id, roomId: rentingRoom.id, days });
              setRentingRoom(null);
            }}
          />
        )}

        {showExtend && myCurrentRoom && (
          <DaysPickerModal
            title={`Extend ${myCurrentRoom.label}`}
            subtitle={`$${myCurrentRoom.price.toLocaleString()} per night · current expiry ${formatExpiryShort(rental?.expiresAt)}`}
            pricePerNight={myCurrentRoom.price}
            currentExpiresAt={rental?.expiresAt ?? null}
            confirmLabel="Extend"
            onCancel={() => setShowExtend(false)}
            onConfirm={(days) => {
              void fetchNui('rentExtend', { days });
              setShowExtend(false);
            }}
          />
        )}
      </div>
    </div>
  );
}

/* ─── live countdown banner ─────────────────────────────── */
function RentalBanner({ room, expiresAt, onExtend, onCheckout }:
  { room: Room; expiresAt: number | null; onExtend: () => void; onCheckout: () => void }) {
  const remaining = useCountdown(expiresAt);

  return (
    <div className="px-5 py-2.5 bg-white/5 border-b border-white/10 flex items-center gap-3 text-[12px] text-nex-bright">
      <FiCheck className="w-3.5 h-3.5 flex-shrink-0" />
      <span className="flex-1">
        You're renting <span className="font-semibold">{room.label}</span>.
        {expiresAt && (
          <>
            {' '}Expires in <span className="font-mono font-semibold tabular-nums">{remaining}</span>.
          </>
        )}
      </span>
      <button onClick={onExtend} className="nex-btn-primary text-[11px] py-1 px-2.5">
        <FiClock className="w-3 h-3" /> Extend
      </button>
      <button onClick={onCheckout} className="nex-btn-danger text-[11px] py-1 px-2.5">
        <FiLogOut className="w-3 h-3" /> Check Out
      </button>
    </div>
  );
}

/* ─── days picker modal ─────────────────────────────────── */
function DaysPickerModal({
  title, subtitle, pricePerNight, currentExpiresAt, confirmLabel, onCancel, onConfirm,
}: {
  title: string;
  subtitle: string;
  pricePerNight: number;
  currentExpiresAt?: number | null;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (days: number) => void;
}) {
  const [days, setDays] = useState(1);
  const total = days * pricePerNight;
  const newExpiresAt = currentExpiresAt
    ? Math.max(currentExpiresAt, Math.floor(Date.now() / 1000)) + days * 86400
    : Math.floor(Date.now() / 1000) + days * 86400;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Enter')  onConfirm(days);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [days, onCancel, onConfirm]);

  const clamp = (n: number) => Math.max(MIN_DAYS, Math.min(MAX_DAYS, Math.floor(n) || MIN_DAYS));

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center animate-fade-in">
      <div className="absolute inset-0 bg-black/75" onClick={onCancel} />
      <div className="relative w-[440px] bg-gradient-panel rounded-nex-lg shadow-modal animate-scale-in overflow-hidden">
        <span className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-nex-accent/55 to-transparent pointer-events-none" />

        <header className="px-5 py-3 border-b border-nex-border flex items-center justify-between">
          <div>
            <h3 className="text-[14px] font-semibold text-nex-bright tracking-tight">{title}</h3>
            <p className="text-[11px] text-nex-muted mt-0.5">{subtitle}</p>
          </div>
          <button onClick={onCancel} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>

        <div className="p-5">
          <label className="nex-label">How many days?</label>
          <div className="flex items-stretch gap-2">
            <button
              onClick={() => setDays((d) => clamp(d - 1))}
              className="nex-btn px-3"
              disabled={days <= MIN_DAYS}
            >
              <FiMinus className="w-3.5 h-3.5" />
            </button>
            <input
              type="number" min={MIN_DAYS} max={MAX_DAYS}
              value={days}
              onChange={(e) => setDays(clamp(+e.target.value))}
              className="nex-input flex-1 text-center text-[16px] font-semibold tabular-nums"
            />
            <button
              onClick={() => setDays((d) => clamp(d + 1))}
              className="nex-btn px-3"
              disabled={days >= MAX_DAYS}
            >
              <FiPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Quick presets */}
          <div className="mt-2 flex gap-1.5">
            {[1, 3, 7, 14, 30].map((d) => (
              <button key={d} onClick={() => setDays(d)}
                className={[
                  'flex-1 text-[11px] py-1 rounded font-mono tabular-nums transition-colors',
                  days === d ? 'bg-white text-nex-bg' : 'bg-nex-elevated text-nex-subtle hover:bg-nex-hover',
                ].join(' ')}>
                {d}d
              </button>
            ))}
          </div>

          {/* Summary */}
          <div className="mt-4 rounded-nex border border-nex-border bg-nex-card divide-y divide-nex-border">
            <SumRow k="Per night" v={`$${pricePerNight.toLocaleString()}`} />
            <SumRow k={`× ${days} day${days === 1 ? '' : 's'}`} v={`$${total.toLocaleString()}`} highlight />
            <SumRow
              k={currentExpiresAt ? 'New expiry' : 'Expires'}
              v={formatAbsolute(newExpiresAt)}
            />
          </div>

          <div className="mt-4 flex gap-2">
            <button onClick={onCancel} className="nex-btn flex-1">Cancel</button>
            <button onClick={() => onConfirm(days)} className="nex-btn-primary flex-1">
              {confirmLabel} for ${total.toLocaleString()}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

function SumRow({ k, v, highlight }: { k: string; v: string; highlight?: boolean }) {
  return (
    <div className="px-3.5 py-2 flex items-center justify-between text-[12px]">
      <span className="text-nex-muted">{k}</span>
      <span className={`font-mono tabular-nums ${highlight ? 'text-nex-bright text-[14px] font-bold' : 'text-nex-text'}`}>{v}</span>
    </div>
  );
}

/* ─── room tile ─────────────────────────────────────────── */
function RoomTile({ room, taken, blocked, onRent }: {
  room: Room; taken: boolean; blocked: boolean; onRent: () => void;
}) {
  const disabled = taken || blocked;
  const features = [
    room.storage  && <FiPackage key="s" className="w-3 h-3" />,
    room.clothing && <FiUser    key="c" className="w-3 h-3" />,
    room.safe     && <FiLock    key="k" className="w-3 h-3" />,
    room.minibar  && <FiCoffee  key="m" className="w-3 h-3" />,
  ].filter(Boolean);

  return (
    <button
      onClick={onRent}
      disabled={disabled}
      className={[
        'group relative text-left rounded-nex border p-2.5 transition-all duration-150 ease-out-expo',
        'flex flex-col gap-1.5 overflow-hidden',
        taken
          ? 'bg-nex-card/50 border-nex-border cursor-not-allowed'
          : blocked
            ? 'bg-nex-card border-nex-border opacity-50 cursor-not-allowed'
            : 'bg-nex-card border-nex-border hover:border-white/40 hover:bg-gradient-card-hover hover:-translate-y-0.5 active:translate-y-0 cursor-pointer',
      ].join(' ')}
      style={!disabled ? { boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.025)' } : undefined}
    >
      <span
        className={[
          'absolute top-2 right-2 inline-flex items-center justify-center w-5 h-5 rounded',
          taken
            ? 'bg-nex-danger-dim text-nex-danger'
            : 'bg-white/10 text-nex-bright group-hover:bg-white group-hover:text-nex-bg transition-colors',
        ].join(' ')}>
        {taken ? <FiLock className="w-2.5 h-2.5" /> : <FiCheck className="w-2.5 h-2.5" />}
      </span>

      <div className="text-[12px] font-semibold tracking-tight text-nex-bright pr-7 truncate">{room.label}</div>
      <div className={`text-[14px] font-bold font-mono tabular-nums ${taken ? 'text-nex-muted' : 'text-nex-bright'}`}>
        ${room.price}<span className="text-[10px] text-nex-dim font-medium ml-0.5">/night</span>
      </div>

      {taken ? (
        <span className="text-[9px] uppercase tracking-[0.10em] font-bold text-nex-danger">Occupied</span>
      ) : features.length > 0 ? (
        <div className="flex items-center gap-1 text-nex-subtle">{features}</div>
      ) : (
        <span className="text-[9px] text-nex-dim italic">basic</span>
      )}
    </button>
  );
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="rounded-nex border border-dashed border-nex-border bg-nex-card/40 p-10 text-center">
      <div className="text-sm text-nex-subtle">{title}</div>
      <div className="text-[12px] text-nex-muted mt-1">{subtitle}</div>
    </div>
  );
}

/* ─── time helpers ─────────────────────────────────────── */
function useCountdown(expiresAtUnix?: number | null): string {
  const [, force] = useState(0);
  useEffect(() => {
    if (!expiresAtUnix) return;
    const i = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(i);
  }, [expiresAtUnix]);
  return formatRemaining(expiresAtUnix);
}

function formatRemaining(expiresAtUnix?: number | null): string {
  if (!expiresAtUnix) return '∞';
  let s = expiresAtUnix - Math.floor(Date.now() / 1000);
  if (s <= 0) return 'expired';
  const d = Math.floor(s / 86400); s -= d * 86400;
  const h = Math.floor(s / 3600);  s -= h * 3600;
  const m = Math.floor(s / 60);    s -= m * 60;
  if (d > 0) return `${d}d ${h.toString().padStart(2, '0')}h ${m.toString().padStart(2, '0')}m`;
  if (h > 0) return `${h}h ${m.toString().padStart(2, '0')}m ${s.toString().padStart(2, '0')}s`;
  return `${m}m ${s.toString().padStart(2, '0')}s`;
}

function formatExpiryShort(expiresAtUnix?: number | null): string {
  if (!expiresAtUnix) return 'never';
  return formatRemaining(expiresAtUnix);
}

function formatAbsolute(unix: number): string {
  const d = new Date(unix * 1000);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
