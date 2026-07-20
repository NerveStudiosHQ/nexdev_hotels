import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion } from 'framer-motion';
import type { Hotel, Room } from '../types';
import { fetchNui } from '../utils/fetchNui';
import { useTilt, staggerContainer, fadeUp, spring, useCountUp } from '../utils/motion';
import { useLocales, fmt } from '../providers/LocaleProvider';
import { useEscapeClose } from '../utils/escape';
import { useModalLayer, useModalDepth } from '../utils/layers';
import {
  FiX, FiHome, FiLock, FiCheck, FiPackage, FiUser, FiCoffee,
  FiChevronLeft, FiChevronRight, FiLogOut, FiPlus, FiMinus, FiClock, FiArchive, FiKey, FiShoppingCart,
} from 'react-icons/fi';

interface RentalEntry {
  hotelId: number;
  roomId: number;
  expiresAt?: number | null;
}

interface Props {
  hotel: Hotel;
  occupancy: number[];   // taken room IDs
  rentals: RentalEntry[];                         // rooms this player holds at THIS hotel
  rentLimits: { perHotel: number; total: number };
  ownershipEnabled: boolean;  // mirrors server's Config.HotelOwnership feature flag
  onClose: () => void;
  onAskConfirm: (
    title: string, message: string, onConfirm: () => void,
    opts?: { confirmLabel?: string; danger?: boolean },
  ) => void;
}

const MIN_DAYS = 1;
const MAX_DAYS = 30;

interface KeyEntry {
  identifier: string;
  name: string;
  online?: boolean;
}

export function RentScreen({ hotel, occupancy, rentals, rentLimits, ownershipEnabled, onClose, onAskConfirm }: Props) {
  const { ui } = useLocales();
  const occupiedSet = useMemo(() => new Set<number>(occupancy ?? []), [occupancy]);
  const isTaken = (id: number) => occupiedSet.has(id);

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
    for (const f of floors) if (grouped.get(f)!.some((r) => !isTaken(r.id))) return f;
    return floors[0] ?? 1;
  }, [floors, grouped, occupancy]);

  const [activeFloor, setActiveFloor] = useState(firstAvailableFloor);
  const [hideOccupied, setHideOccupied] = useState(false);

  // Modals
  const [rentingRoom, setRentingRoom] = useState<Room | null>(null);
  const [extendRoom, setExtendRoom] = useState<{ room: Room; expiresAt: number | null } | null>(null);
  const [keysRoom, setKeysRoom] = useState<Room | null>(null);
  const [keys, setKeys] = useState<KeyEntry[]>([]);
  const [keysLoading, setKeysLoading] = useState(false);
  const [keyMessage, setKeyMessage] = useState<{ text: string; type: 'success' | 'error' } | null>(null);

  // Esc unwinds one layer at a time via the global stack — sub-dialogs
  // register their own handlers above this one.
  useEscapeClose(true, onClose);

  // Only the topmost layer stays visible: while any dialog is open the rent
  // screen steps aside completely and returns when the dialog closes.
  const modalDepth = useModalDepth();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (rentingRoom || extendRoom || keysRoom) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        const idx = floors.indexOf(activeFloor);
        if (idx === -1) return;
        const next = e.key === 'ArrowLeft' ? Math.max(0, idx - 1) : Math.min(floors.length - 1, idx + 1);
        setActiveFloor(floors[next]);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [floors, activeFloor, rentingRoom, extendRoom, keysRoom]);

  const totalRooms     = hotel.rooms.length;
  const occupiedCount  = hotel.rooms.filter((r) => isTaken(r.id)).length;
  const availableCount = totalRooms - occupiedCount;
  const minPrice = totalRooms > 0 ? hotel.rooms.reduce((m, r) => Math.min(m, r.price || Infinity), Infinity) : 0;
  const maxPrice = hotel.rooms.reduce((m, r) => Math.max(m, r.price || 0), 0);

  // Every room this player currently holds at this hotel, sorted floor → number.
  const myRoomsHere = useMemo(() => {
    const byId = new Map(hotel.rooms.map((r) => [r.id, r]));
    return rentals
      .filter((rt) => rt.hotelId === hotel.id && byId.has(rt.roomId))
      .map((rt) => ({ room: byId.get(rt.roomId)!, expiresAt: rt.expiresAt ?? null }))
      .sort((a, b) =>
        a.room.floor_number - b.room.floor_number || a.room.room_number - b.room.room_number);
  }, [rentals, hotel]);
  const ownedIds = useMemo(() => new Set(myRoomsHere.map((m) => m.room.id)), [myRoomsHere]);
  const perHotelLimit = Math.max(1, rentLimits?.perHotel ?? 1);
  const atHotelLimit = myRoomsHere.length >= perHotelLimit;

  const visibleRooms = useMemo(() => {
    const list = grouped.get(activeFloor) ?? [];
    return hideOccupied ? list.filter((r) => !isTaken(r.id)) : list;
  }, [grouped, activeFloor, hideOccupied, occupancy]);

  const stepFloor = (dir: -1 | 1) => {
    const idx = floors.indexOf(activeFloor);
    if (idx === -1) return;
    const next = Math.max(0, Math.min(floors.length - 1, idx + dir));
    setActiveFloor(floors[next]);
  };

  const refreshKeys = async (roomId: number) => {
    setKeysLoading(true);
    const res = await fetchNui<{ ok?: boolean; keys?: KeyEntry[]; message?: string }>('rentManageKeys', { roomId });
    setKeysLoading(false);
    if (res?.ok === false) {
      setKeyMessage({ text: res.message ?? ui.keys_load_failed, type: 'error' });
      return;
    }
    setKeys(res?.keys ?? []);
  };

  const openKeys = (room: Room) => {
    setKeysRoom(room);
    setKeyMessage(null);
    void refreshKeys(room.id);
  };

  return (
    <motion.div
      className="absolute inset-0 flex items-center justify-center"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
    >
      <motion.div
        className="nex-glass relative w-[min(1180px,calc(92vw/var(--ui-scale)))] h-[min(800px,calc(90vh/var(--ui-scale)))] flex flex-col rounded-[12px] overflow-hidden"
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{
          opacity: modalDepth > 0 ? 0 : 1,
          scale: modalDepth > 0 ? 0.98 : 1,
          y: 0,
        }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        style={{ pointerEvents: modalDepth > 0 ? 'none' : 'auto' }}
      >
        {/* ── Cinematic hero header ── */}
        <header className="relative shrink-0 h-[150px] overflow-hidden">
          {hotel.image ? (
            <motion.img
              key={hotel.image} src={hotel.image} alt=""
              initial={{ scale: 1.14, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 w-full h-full object-cover"
            />
          ) : (
            <div className="absolute inset-0 bg-nex-bg" />
          )}
          {/* Scrim over the photo fading into the solid panel surface below */}
          <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(26,27,30,0.4) 0%, rgba(26,27,30,0.75) 55%, #1a1b1e 100%)' }} />

          <div className="relative h-full flex flex-col justify-between p-5">
            <div className="flex items-start justify-end gap-1.5">
              {ownershipEnabled && !hotel.owner_identifier && hotel.retail_price > 0 && hotel.job_name && (
                <motion.button
                  whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={spring}
                  onClick={() => onAskConfirm(
                    ui.confirm_buy_title,
                    fmt(ui.confirm_buy_msg, { hotel: hotel.name, price: hotel.retail_price.toLocaleString(), job: hotel.job_name ?? '' }),
                    () => { void fetchNui('rentBuyHotel'); },
                    { confirmLabel: fmt(ui.confirm_buy_label, { price: hotel.retail_price.toLocaleString() }) },
                  )}
                  className="nex-btn-primary h-8 px-3 text-[12px]"
                  title={fmt(ui.buy_for_sale_title, { job: hotel.job_name ?? '' })}
                >
                  <FiShoppingCart className="w-3.5 h-3.5" />
                  {fmt(ui.btn_buy, { price: hotel.retail_price.toLocaleString() })}
                </motion.button>
              )}
              <button onClick={() => fetchNui('rentRecovery')} className="nex-btn h-8 px-3 text-[12px]" title={ui.btn_recovery_title}>
                <FiArchive className="w-3.5 h-3.5" />
                {ui.btn_recovery}
              </button>
              <motion.button
                whileHover={{ rotate: 90 }} whileTap={{ scale: 0.9 }} transition={spring} onClick={onClose}
                className="w-9 h-9 rounded-nex border border-nex-border-light bg-nex-card hover:bg-nex-hover hover:border-nex-border-bright flex items-center justify-center text-nex-subtle hover:text-white transition-colors"
              >
                <FiX className="w-4 h-4" />
              </motion.button>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <motion.h2
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  className="text-[22px] font-bold text-white truncate tracking-tight leading-tight"
                  style={{ textShadow: '0 2px 18px rgba(0,0,0,0.55)' }}
                >
                  {hotel.name}
                </motion.h2>
                <p className="text-[13px] text-nex-subtle mt-2 flex items-center gap-1.5">
                  <FiHome className="w-3 h-3 text-nex-accent-soft" /> {ui.rent_subtitle}
                </p>
              </div>

              {/* compact stat strip */}
              <div className="flex items-stretch gap-2 shrink-0">
                <HeroStat label={ui.stat_available} value={availableCount} total={totalRooms} tone={availableCount > 0 ? 'good' : 'muted'} />
                <HeroStat label={ui.stat_occupied} value={occupiedCount} total={totalRooms} tone={occupiedCount > 0 ? 'warn' : 'muted'} />
                <HeroPrice min={minPrice} max={maxPrice} />
              </div>
            </div>
          </div>
        </header>

        {/* Rooms you rent here — one banner per room (scrolls if you hold many) */}
        {myRoomsHere.length > 0 && (
          <div className="shrink-0 max-h-[156px] overflow-y-auto scrollbar-hide">
            {myRoomsHere.map(({ room, expiresAt }) => (
              <RentalBanner
                key={room.id}
                room={room}
                expiresAt={expiresAt}
                onExtend={() => setExtendRoom({ room, expiresAt })}
                onManageKeys={() => openKeys(room)}
                onCheckout={() => {
                  onAskConfirm(
                    ui.confirm_checkout_title,
                    fmt(ui.confirm_checkout_msg, { room: room.label }),
                    () => { void fetchNui('rentCheckout', { roomId: room.id }); },
                    { confirmLabel: ui.btn_checkout, danger: true },
                  );
                }}
              />
            ))}
          </div>
        )}

        {/* Floor pills */}
        {floors.length > 0 && (
          <div className="px-5 py-2.5 border-b border-nex-border bg-nex-bg flex items-center gap-2">
            <button onClick={() => stepFloor(-1)} disabled={floors.indexOf(activeFloor) === 0}
              className="nex-btn-ghost p-1.5 disabled:opacity-30">
              <FiChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="flex-1 flex items-center gap-1 overflow-x-auto">
              {floors.map((f) => {
                const list = grouped.get(f)!;
                const avail = list.filter((r) => !isTaken(r.id)).length;
                const active = f === activeFloor;
                return (
                  <button key={f} onClick={() => setActiveFloor(f)}
                    className={[
                      'flex-shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-nex text-[13px] font-semibold transition-all',
                      active
                        ? 'bg-white text-accent-fg shadow-[0_0_0_1px_rgb(var(--nex-accent-rgb)_/_0.30),0_4px_10px_-2px_rgb(var(--nex-accent-rgb)_/_0.18)]'
                        : 'bg-nex-elevated text-nex-text border border-nex-border hover:bg-nex-hover hover:border-nex-border-light',
                    ].join(' ')}>
                    <span>{ui.floor_label} {f}</span>
                    <span className={[
                      'font-mono tabular-nums text-[11px] px-1.5 py-px rounded',
                      active ? 'bg-black/15 text-accent-fg' : avail === 0 ? 'bg-nex-danger-dim text-nex-danger' : 'bg-nex-active text-white',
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
            <label className="inline-flex items-center gap-1.5 text-[12px] text-nex-text cursor-pointer flex-shrink-0">
              <input type="checkbox" checked={hideOccupied} onChange={(e) => setHideOccupied(e.target.checked)} />
              <span>{ui.hide_occupied}</span>
            </label>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-5 scrollbar-hide">
          {totalRooms === 0 && <EmptyState title={ui.empty_no_rooms_title} subtitle={ui.empty_no_rooms_sub} />}
          {totalRooms > 0 && visibleRooms.length === 0 && (
            <EmptyState title={ui.empty_no_match_title} subtitle={ui.empty_no_match_sub} />
          )}
          {visibleRooms.length > 0 && (
            <motion.div
              key={activeFloor}
              variants={staggerContainer(0.035, 0.02)}
              initial="hidden" animate="show"
              className="grid grid-cols-5 gap-3"
              style={{ perspective: 1100 }}
            >
              {visibleRooms.map((room) => (
                <RoomTile key={room.id} room={room}
                  taken={isTaken(room.id)}
                  owned={ownedIds.has(room.id)}
                  blocked={atHotelLimit && !ownedIds.has(room.id)}
                  onRent={() => setRentingRoom(room)} />
              ))}
            </motion.div>
          )}
        </div>

        <footer className="px-5 py-2.5 border-t border-nex-border bg-nex-bg rounded-b-[12px] flex items-center justify-between text-[12px] text-nex-muted">
          <div className="flex items-center gap-3">
            <span><span className="font-mono bg-nex-elevated px-1.5 py-0.5 rounded text-nex-text">←</span> <span className="font-mono bg-nex-elevated px-1.5 py-0.5 rounded text-nex-text">→</span> {ui.footer_floor}</span>
            <span><span className="font-mono bg-nex-elevated px-1.5 py-0.5 rounded text-nex-text">Esc</span> {ui.footer_close}</span>
          </div>
          <div>
            {atHotelLimit
              ? (perHotelLimit > 1
                  ? fmt(ui.footer_limit_reached, { count: myRoomsHere.length, max: perHotelLimit })
                  : ui.footer_limit_reached_one)
              : perHotelLimit > 1
                ? fmt(ui.footer_rent_upto, { max: perHotelLimit, count: myRoomsHere.length })
                : ui.footer_click_rent}
          </div>
        </footer>

        {rentingRoom && (
          <DaysPickerModal
            title={fmt(ui.days_rent_title, { room: rentingRoom.label })}
            subtitle={fmt(ui.days_per_night_sub, { price: rentingRoom.price.toLocaleString() })}
            pricePerNight={rentingRoom.price}
            confirmLabel={ui.btn_rent}
            onCancel={() => setRentingRoom(null)}
            onConfirm={(days) => {
              void fetchNui('rentRoom', { hotelId: hotel.id, roomId: rentingRoom.id, days });
              setRentingRoom(null);
            }}
          />
        )}

        {extendRoom && (
          <DaysPickerModal
            title={fmt(ui.days_extend_title, { room: extendRoom.room.label })}
            subtitle={fmt(ui.days_extend_sub, { price: extendRoom.room.price.toLocaleString(), expiry: extendRoom.expiresAt ? formatRemaining(extendRoom.expiresAt) : ui.expiry_never })}
            pricePerNight={extendRoom.room.price}
            currentExpiresAt={extendRoom.expiresAt}
            confirmLabel={ui.btn_extend}
            onCancel={() => setExtendRoom(null)}
            onConfirm={(days) => {
              void fetchNui('rentExtend', { roomId: extendRoom.room.id, days });
              setExtendRoom(null);
            }}
          />
        )}

        {keysRoom && (
          <KeyManagerModal
            room={keysRoom}
            keys={keys}
            loading={keysLoading}
            message={keyMessage}
            onMessage={setKeyMessage}
            onRefresh={() => refreshKeys(keysRoom.id)}
            onClose={() => setKeysRoom(null)}
          />
        )}
      </motion.div>
    </motion.div>
  );
}

function KeyManagerModal({
  room, keys, loading, message, onMessage, onRefresh, onClose,
}: {
  room: Room;
  keys: KeyEntry[];
  loading: boolean;
  message: { text: string; type: 'success' | 'error' } | null;
  onMessage: (msg: { text: string; type: 'success' | 'error' } | null) => void;
  onRefresh: () => Promise<void>;
  onClose: () => void;
}) {
  const { ui } = useLocales();
  const [playerId, setPlayerId] = useState('');
  const [busy, setBusy] = useState(false);

  const giveKey = async () => {
    const id = Number(playerId);
    if (!Number.isInteger(id) || id <= 0) {
      onMessage({ text: ui.keys_enter_valid_id, type: 'error' });
      return;
    }
    setBusy(true);
    const res = await fetchNui<{ ok?: boolean; message?: string }>('rentGiveKey', { roomId: room.id, playerId: id });
    setBusy(false);
    if (res?.ok) {
      setPlayerId('');
      onMessage({ text: res.message ?? ui.keys_given, type: 'success' });
      await onRefresh();
    } else {
      onMessage({ text: res?.message ?? ui.keys_give_failed, type: 'error' });
    }
  };

  const removeKey = async (identifier: string) => {
    setBusy(true);
    const res = await fetchNui<{ ok?: boolean; message?: string }>('rentRemoveKey', { roomId: room.id, identifier });
    setBusy(false);
    if (res?.ok) {
      onMessage({ text: res.message ?? ui.keys_removed, type: 'success' });
      await onRefresh();
    } else {
      onMessage({ text: res?.message ?? ui.keys_remove_failed, type: 'error' });
    }
  };

  useEscapeClose(true, onClose);
  const { isTop } = useModalLayer(true);

  return createPortal(
    <div
      className={`fixed inset-0 z-[60] flex items-center justify-center animate-fade-in transition-opacity duration-200 ${
        isTop ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="absolute inset-0 bg-black/75" onMouseDown={(e) => e.target === e.currentTarget && onClose()} />
      <div className="relative w-[520px] nex-glass rounded-nex-lg animate-scale-in overflow-hidden">
        <header className="px-5 py-3.5 border-b border-nex-border bg-nex-bg flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-white tracking-tight">{ui.keys_title}</h3>
            <p className="text-[12px] text-nex-muted mt-0.5">{room.label}</p>
          </div>
          <button onClick={onClose} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>

        <div className="p-5">
          <label className="nex-label">{ui.keys_player_id}</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={playerId}
              onChange={(e) => setPlayerId(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') void giveKey(); }}
              placeholder={ui.keys_player_id_ph}
              className="nex-input flex-1 font-mono tabular-nums"
              autoFocus
            />
            <button onClick={giveKey} disabled={busy} className="nex-btn-primary px-4">
              <FiKey className="w-3.5 h-3.5" /> {ui.keys_give}
            </button>
          </div>

          {message && (
            <div className={[
              'mt-3 px-3 py-2 rounded-nex border text-[13px]',
              message.type === 'success'
                ? 'bg-nex-card border-nex-border-bright text-nex-bright'
                : 'bg-nex-danger-dim border-[#4a2a2d] text-nex-danger',
            ].join(' ')}>
              {message.text}
            </div>
          )}

          <div className="mt-5">
            <div className="flex items-center justify-between mb-2">
              <div className="nex-section-header">{ui.keys_active}</div>
              <button onClick={() => { void onRefresh(); }} disabled={loading || busy} className="nex-btn-ghost text-[12px]">
                {ui.keys_refresh}
              </button>
            </div>

            <div className="rounded-nex border border-nex-border bg-nex-card overflow-hidden">
              {loading ? (
                <div className="px-4 py-6 text-center text-[13px] text-nex-muted">{ui.keys_loading}</div>
              ) : keys.length === 0 ? (
                <div className="px-4 py-6 text-center text-[13px] text-nex-muted">{ui.keys_none}</div>
              ) : (
                keys.map((key) => (
                  <div key={key.identifier} className="px-4 py-3 border-b border-nex-border last:border-b-0 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-md bg-nex-elevated border border-nex-border-light flex items-center justify-center text-nex-bright">
                      <FiUser className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[14px] font-semibold text-white truncate">{key.name || ui.keys_unknown_player}</div>
                      <div className="text-[11px] text-nex-muted font-mono truncate">{key.identifier}</div>
                    </div>
                    <span className={['text-[11px] font-semibold', key.online ? 'text-nex-bright' : 'text-nex-muted'].join(' ')}>
                      {key.online ? ui.keys_online : ui.keys_offline}
                    </span>
                    <button onClick={() => { void removeKey(key.identifier); }} disabled={busy} className="nex-btn-danger h-8 px-3 text-[12px]">
                      {ui.keys_remove}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

/* ─── live countdown banner ─────────────────────────────── */
function RentalBanner({ room, expiresAt, onExtend, onManageKeys, onCheckout }:
  { room: Room; expiresAt: number | null; onExtend: () => void; onManageKeys: () => void; onCheckout: () => void }) {
  const { ui } = useLocales();
  const remaining = useCountdown(expiresAt);
  const [bannerPre, bannerPost] = ui.banner_renting.split('{room}');

  // Visually flash the banner whenever the expiry changes (rent / extend) so
  // the player gets immediate confirmation the timer was updated.
  const prevRef = useRef<number | null | undefined>(expiresAt);
  const [justUpdated, setJustUpdated] = useState(false);
  useEffect(() => {
    if (prevRef.current !== expiresAt && prevRef.current !== undefined) {
      setJustUpdated(true);
      const t = setTimeout(() => setJustUpdated(false), 1400);
      prevRef.current = expiresAt;
      return () => clearTimeout(t);
    }
    prevRef.current = expiresAt;
  }, [expiresAt]);

  return (
    <div
      className={[
        'px-5 py-2.5 border-b border-nex-border flex items-center gap-3 text-[13px] text-nex-bright transition-colors duration-700',
        justUpdated ? 'bg-nex-active' : 'bg-nex-card',
      ].join(' ')}
    >
      <FiCheck className="w-3.5 h-3.5 flex-shrink-0" />
      <span className="flex-1">
        {bannerPre}<span className="font-semibold">{room.label}</span>{bannerPost}
        {expiresAt && (
          <>
            {' '}{ui.banner_expires_in}{' '}
            <span
              className={[
                'font-mono font-semibold tabular-nums transition-colors duration-700',
                justUpdated ? 'text-white' : 'text-nex-bright',
              ].join(' ')}
            >
              {remaining}
            </span>
            .
          </>
        )}
      </span>
      <button onClick={onExtend} className="nex-btn-primary h-8 px-3 text-[12px]">
        <FiClock className="w-3 h-3" /> {ui.btn_extend}
      </button>
      <button onClick={onManageKeys} className="nex-btn h-8 px-3 text-[12px]">
        <FiKey className="w-3 h-3" /> {ui.btn_keys}
      </button>
      <button onClick={onCheckout} className="nex-btn-danger h-8 px-3 text-[12px]">
        <FiLogOut className="w-3 h-3" /> {ui.btn_checkout}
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
  const { ui } = useLocales();
  const [days, setDays] = useState(1);
  const total = days * pricePerNight;
  const newExpiresAt = currentExpiresAt
    ? Math.max(currentExpiresAt, Math.floor(Date.now() / 1000)) + days * 86400
    : Math.floor(Date.now() / 1000) + days * 86400;

  useEscapeClose(true, onCancel);
  const { isTop } = useModalLayer(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') onConfirm(days);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [days, onConfirm]);

  const clamp = (n: number) => Math.max(MIN_DAYS, Math.min(MAX_DAYS, Math.floor(n) || MIN_DAYS));

  return createPortal(
    <div
      className={`fixed inset-0 z-[60] flex items-center justify-center animate-fade-in transition-opacity duration-200 ${
        isTop ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      <div className="absolute inset-0 bg-black/75" onMouseDown={(e) => e.target === e.currentTarget && onCancel()} />
      <div className="relative w-[440px] nex-glass rounded-nex-lg animate-scale-in overflow-hidden">
        <header className="px-5 py-3.5 border-b border-nex-border bg-nex-bg flex items-center justify-between">
          <div>
            <h3 className="text-[15px] font-semibold text-white tracking-tight">{title}</h3>
            <p className="text-[12px] text-nex-muted mt-0.5">{subtitle}</p>
          </div>
          <button onClick={onCancel} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>

        <div className="p-5">
          <label className="nex-label">{ui.days_question}</label>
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
                  'flex-1 h-8 rounded-nex text-[12px] font-mono tabular-nums transition-colors',
                  days === d ? 'bg-white text-accent-fg' : 'bg-nex-elevated text-nex-subtle hover:bg-nex-hover',
                ].join(' ')}>
                {d}d
              </button>
            ))}
          </div>

          {/* Summary */}
          <div className="mt-4 rounded-nex border border-nex-border bg-nex-card divide-y divide-nex-border">
            <SumRow k={ui.days_per_night_row} v={`$${pricePerNight.toLocaleString()}`} />
            <SumRow k={fmt(ui.days_count_row, { days })} v={`$${total.toLocaleString()}`} highlight />
            <SumRow
              k={currentExpiresAt ? ui.days_new_expiry : ui.days_expires}
              v={formatAbsolute(newExpiresAt)}
            />
          </div>

        </div>

        <div className="px-5 py-3.5 border-t border-nex-border bg-nex-bg flex gap-2">
          <button onClick={onCancel} className="nex-btn flex-1">{ui.btn_cancel}</button>
          <button onClick={() => onConfirm(days)} className="nex-btn-primary flex-1">
            {fmt(ui.confirm_for_amount, { label: confirmLabel, total: total.toLocaleString() })}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

function SumRow({ k, v, highlight }: { k: string; v: string; highlight?: boolean }) {
  return (
    <div className="px-3.5 py-2.5 flex items-center justify-between text-[13px]">
      <span className="text-nex-muted">{k}</span>
      <span className={`font-mono tabular-nums ${highlight ? 'text-nex-bright text-[14px] font-bold' : 'text-nex-text'}`}>{v}</span>
    </div>
  );
}

/* ─── glassy hero stat pills ─────────────────────────────── */
function HeroStat({ label, value, total, tone }: {
  label: string; value: number; total: number; tone: 'good' | 'warn' | 'muted';
}) {
  const color = { good: 'text-nex-bright', warn: 'text-nex-danger', muted: 'text-nex-subtle' }[tone];
  const shown = useCountUp(value, 600);
  return (
    <div className="nex-card rounded-nex px-3.5 py-2 min-w-[82px] text-center">
      <div className="text-[11px] font-semibold text-nex-muted">{label}</div>
      <div className="flex items-baseline justify-center gap-1 mt-1">
        <span className={`text-[22px] font-extrabold tabular-nums leading-none ${color}`}>{shown}</span>
        <span className="text-[11px] text-nex-dim">/{total}</span>
      </div>
    </div>
  );
}

function HeroPrice({ min, max }: { min: number; max: number }) {
  const { ui } = useLocales();
  const has = min !== Infinity && max !== 0;
  const same = min === max;
  return (
    <div className="nex-card rounded-nex px-3.5 py-2 min-w-[92px] text-center">
      <div className="text-[11px] font-semibold text-nex-muted">{has && !same ? ui.price_from : ui.price_label}</div>
      <div className="text-[19px] font-extrabold tabular-nums text-nex-bright leading-none mt-1">
        {has ? `$${min.toLocaleString()}` : '—'}
      </div>
    </div>
  );
}

/* ─── room tile ─────────────────────────────────────────── */
function RoomTile({ room, taken, owned, blocked, onRent }: {
  room: Room; taken: boolean; owned?: boolean; blocked: boolean; onRent: () => void;
}) {
  const { ui } = useLocales();
  const disabled = owned || taken || blocked;
  const tilt = useTilt(9);
  const features = [
    room.storage  && <FiPackage key="s" className="w-3 h-3" />,
    room.clothing && <FiUser    key="c" className="w-3 h-3" />,
    room.safe     && <FiLock    key="k" className="w-3 h-3" />,
    room.minibar  && <FiCoffee  key="m" className="w-3 h-3" />,
  ].filter(Boolean);

  return (
    <motion.button
      variants={fadeUp}
      onClick={onRent}
      disabled={disabled}
      {...(disabled ? {} : tilt.handlers)}
      whileHover={disabled ? undefined : { scale: 1.04 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      className={[
        'group relative text-left rounded-nex border p-3 min-h-[108px] will-change-transform overflow-hidden flex flex-col',
        owned
          ? 'bg-nex-hover border-nex-border-bright cursor-default gap-1.5'
          : taken
            ? 'bg-nex-danger-dim border-[#4a2a2d] cursor-not-allowed'
            : blocked
              ? 'bg-nex-card border-nex-border-light opacity-50 cursor-not-allowed gap-1.5'
              : 'nex-card border-nex-border-light hover:border-nex-border-bright hover:bg-nex-hover cursor-pointer gap-1.5',
      ].join(' ')}
      style={
        owned
          ? { boxShadow: 'inset 0 0 0 1px rgb(var(--nex-accent-rgb) / 0.35)' }
          : !disabled
            ? { ...tilt.style, boxShadow: '0 14px 30px -18px rgba(0,0,0,0.8)' }
            : undefined
      }
    >
      {owned ? (
        <>
          <div className="relative z-10 text-[13px] font-semibold text-nex-bright truncate">{room.label}</div>
          <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-1.5">
            <span className="w-9 h-9 rounded-full flex items-center justify-center border border-nex-border-bright bg-nex-active">
              <FiKey className="w-4 h-4 text-white" />
            </span>
            <span className="text-[11px] font-bold text-white tracking-[0.04em]">{ui.tile_yours}</span>
          </div>
        </>
      ) : taken ? (
        <>
          {/* faint diagonal hazard texture + corner glow */}
          <span aria-hidden className="absolute inset-0 rounded-nex pointer-events-none opacity-[0.09]"
            style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #f87171 0px, #f87171 7px, transparent 7px, transparent 15px)' }} />
          <span aria-hidden className="absolute -top-7 -right-7 w-16 h-16 rounded-full pointer-events-none"
            style={{ background: 'radial-gradient(circle, rgba(248,113,113,0.32), transparent 70%)' }} />

          <div className="relative z-10 text-[13px] font-semibold text-[#fca5a5] truncate">{room.label}</div>

          <div className="relative z-10 flex-1 flex flex-col items-center justify-center gap-1.5">
            <motion.span
              initial={{ scale: 0.5, opacity: 0, rotate: -8 }}
              animate={{ scale: 1, opacity: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 20 }}
              className="w-9 h-9 rounded-full flex items-center justify-center border border-[#6e3a3e] bg-[#3a2528]"
            >
              <FiLock className="w-4 h-4 text-nex-danger" />
            </motion.span>
            <span className="text-[11px] font-bold text-nex-danger tracking-[0.04em]">{ui.tile_occupied}</span>
          </div>
        </>
      ) : (
        <>
          {/* Top-right available badge */}
          <span className="absolute top-2 right-2 inline-flex items-center justify-center w-5 h-5 rounded z-10 bg-nex-active text-white group-hover:bg-white group-hover:text-accent-fg transition-colors">
            <FiCheck className="w-2.5 h-2.5" />
          </span>

          <div className="text-[13px] font-semibold tracking-tight pr-7 truncate relative z-[5] text-nex-bright">
            {room.label}
          </div>
          <div className="text-[14px] font-bold tabular-nums relative z-[5] text-nex-bright">
            ${room.price}<span className="text-[11px] text-nex-dim font-medium ml-0.5">{ui.per_night}</span>
          </div>

          {features.length > 0 ? (
            <div className="flex items-center gap-1 text-nex-subtle">{features}</div>
          ) : (
            <span className="text-[11px] text-nex-dim italic">{ui.tile_basic}</span>
          )}
        </>
      )}
    </motion.button>
  );
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="rounded-nex border border-dashed border-nex-border bg-nex-card/40 p-10 text-center">
      <div className="text-[14px] font-medium text-nex-subtle">{title}</div>
      <div className="text-[13px] text-nex-muted mt-1">{subtitle}</div>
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

function formatAbsolute(unix: number): string {
  const d = new Date(unix * 1000);
  return d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
