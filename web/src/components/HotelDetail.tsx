import { useEffect, useState } from 'react';
import type { Hotel, Room, Elevator, ElevatorStop, PanelMode } from '../types';
import { fetchNui } from '../utils/fetchNui';
import { useLocales, fmt, fmtJsx } from '../providers/LocaleProvider';
import { motion, AnimatePresence } from 'framer-motion';
import { slideVariants, spring, useCountUp } from '../utils/motion';
import { Row, Toggle, Dropdown } from './ui';
import {
  FiEdit2, FiMapPin, FiTrash2, FiPlus, FiHome, FiLogOut, FiPackage,
  FiUser, FiLock, FiCoffee, FiGrid, FiNavigation, FiArrowUp, FiBriefcase, FiDollarSign, FiTag,
} from 'react-icons/fi';

type AskConfirm = (
  title: string, message: string, onConfirm: () => void,
  opts?: { confirmLabel?: string; danger?: boolean },
) => void;

type AskPrompt = (
  title: string, onConfirm: (value: string) => void,
  opts?: { label?: string; defaultValue?: string; placeholder?: string; confirmLabel?: string },
) => void;

type Features = {
  hotelOwnership: boolean;
  rentMinDays: number;
  rentMaxDays: number;
};

interface Props {
  hotel: Hotel;
  features: Features;
  mode: PanelMode;
  onAddRoom: () => void;
  onEditRoom: (id: number) => void;
  onAskConfirm: AskConfirm;
  onAskPrompt: AskPrompt;
  onDeleted: () => void;
}

const fmtCoords = (c?: { x: number; y: number; z: number } | null) =>
  c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}` : '—';

const TAB_ORDER: Tab[] = ['details', 'rooms', 'elevators'];

export function HotelDetail({ hotel, features, mode, onAddRoom, onEditRoom, onAskConfirm, onAskPrompt, onDeleted }: Props) {
  const { ui } = useLocales();
  const isOwner = mode === 'owner';
  const [tab, setTab] = useState<Tab>('details');
  const [dir, setDir] = useState<1 | -1>(1);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(hotel.name);

  const changeTab = (t: Tab) => {
    setDir(TAB_ORDER.indexOf(t) >= TAB_ORDER.indexOf(tab) ? 1 : -1);
    setTab(t);
  };

  const roomsUp = useCountUp(hotel.rooms.length, 300);
  const priceUp = useCountUp(hotel.retail_price || 0, 320);

  // Re-sync the local rename buffer from the server prop whenever it changes
  // (and we're NOT actively typing). Prevents the input from getting stuck on
  // a stale value if a sync arrives between renames.
  useEffect(() => {
    if (!renaming) setName(hotel.name);
  }, [hotel.name, renaming]);

  const renameSubmit = async () => {
    if (name && name !== hotel.name) await fetchNui('updateHotel', { id: hotel.id, name });
    setRenaming(false);
  };

  const requestDelete = () => onAskConfirm(
    ui.confirm_delete_hotel_title,
    fmt(ui.confirm_delete_hotel_msg, { hotel: hotel.name, count: hotel.rooms.length }),
    async () => {
      await fetchNui('deleteHotel', { id: hotel.id });
      onDeleted();
    },
    { confirmLabel: ui.confirm_delete_hotel_title, danger: true },
  );

  return (
    <div className="h-full flex flex-col">
      {/* ── Hero header ── */}
      <div className="relative shrink-0 h-[170px] overflow-hidden">
        {hotel.image ? (
          <motion.img
            key={hotel.image}
            src={hotel.image} alt=""
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-nexdev-bg" />
        )}
        {/* Scrim over the photo fading into the solid panel surface below */}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(26,27,30,0.35) 0%, rgba(26,27,30,0.72) 52%, #1a1b1e 100%)' }} />

        <div className="relative h-full flex flex-col justify-end px-7 pb-4">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              {renaming ? (
                <input
                  autoFocus value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={renameSubmit}
                  onKeyDown={(e) => e.key === 'Enter' ? renameSubmit() : e.key === 'Escape' && setRenaming(false)}
                  className="nexdev-input text-[19px] font-bold max-w-md"
                />
              ) : (
                <div className="flex items-center gap-2 group">
                  <motion.h2
                    initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className="text-[24px] font-bold text-white truncate tracking-tight leading-tight"
                    style={{ textShadow: '0 2px 18px rgba(0,0,0,0.55)' }}
                  >
                    {hotel.name}
                  </motion.h2>
                  <button onClick={() => setRenaming(true)} className="nexdev-btn-ghost p-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <FiEdit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <motion.div
                initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.03, duration: 0.18 }}
                className="mt-3 flex flex-wrap items-center gap-2"
              >
                <StatChip icon={<FiGrid />} value={fmt(ui.mgmt_rooms_count, { count: roomsUp })} />
                {hotel.interior_type && <StatChip icon={<FiTag />} value={hotel.interior_type.toUpperCase()} />}
                {features.hotelOwnership && hotel.retail_price > 0 && (
                  <StatChip icon={<FiDollarSign />} value={`$${priceUp.toLocaleString()}`} />
                )}
                {features.hotelOwnership && hotel.owner_name && <StatChip icon={<FiUser />} value={hotel.owner_name} accent />}
                {features.hotelOwnership && hotel.job_name && <StatChip icon={<FiBriefcase />} value={hotel.job_name} accent />}
                <span className="text-[12px] text-nexdev-dim font-mono tabular-nums ml-0.5">#{hotel.id}</span>
              </motion.div>
            </div>

            {!isOwner && (
              <motion.button
                whileTap={{ scale: 0.96 }} transition={spring}
                onClick={requestDelete} className="nexdev-btn-danger shrink-0"
              >
                <FiTrash2 className="w-3.5 h-3.5" /> {ui.btn_delete}
              </motion.button>
            )}
          </div>
        </div>
      </div>

      <Tabs tab={tab} onChange={changeTab} roomsCount={hotel.rooms.length} elevatorsCount={hotel.elevators.length} />

      <div className="flex-1 overflow-y-auto px-7 pb-7 scrollbar-hide">
        <AnimatePresence mode="wait" custom={dir}>
          <motion.div key={tab} custom={dir} variants={slideVariants} initial="hidden" animate="show" exit="exit">
            {tab === 'details' && <DetailsTab hotel={hotel} features={features} mode={mode} />}
            {tab === 'rooms'   && <RoomsTab hotel={hotel} onAdd={onAddRoom} onEdit={onEditRoom} />}
            {tab === 'elevators' && <ElevatorsTab hotel={hotel} onAskConfirm={onAskConfirm} onAskPrompt={onAskPrompt} />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function StatChip({ icon, value, accent }: { icon: React.ReactNode; value: React.ReactNode; accent?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-nexdev text-[13px] font-semibold border tabular-nums [&>svg]:w-3.5 [&>svg]:h-3.5 ${
      accent ? 'text-white border-nexdev-border-bright bg-nexdev-hover' : 'text-nexdev-subtle border-nexdev-border-light bg-nexdev-card'
    }`}>
      {icon}
      {value}
    </span>
  );
}

/* ─── Segmented tabs — deterministic sliding indicator ──────── */
type Tab = 'details' | 'rooms' | 'elevators';

function Tabs({ tab, onChange, roomsCount, elevatorsCount }: {
  tab: Tab; onChange: (t: Tab) => void; roomsCount: number; elevatorsCount: number;
}) {
  const { ui } = useLocales();
  const items: { key: Tab; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'details', label: ui.tab_details, icon: <FiHome /> },
    { key: 'rooms', label: ui.tab_rooms, icon: <FiGrid />, count: roomsCount },
    { key: 'elevators', label: ui.tab_elevators, icon: <FiArrowUp />, count: elevatorsCount },
  ];
  const idx = Math.max(0, items.findIndex((it) => it.key === tab));
  return (
    <div className="px-7 pt-4 pb-4">
      {/* The indicator slides between equal-width segments via a deterministic
          CSS transform so it stays still under the resolution scaling. */}
      <div className="relative flex h-12 p-1 rounded-nexdev bg-nexdev-bg border border-nexdev-border">
        <span
          className="absolute top-1 bottom-1 left-1 rounded-[6px] bg-nexdev-active shadow-[0_1px_3px_rgba(0,0,0,0.35)] transition-transform duration-150 ease-out"
          style={{ width: `calc((100% - 8px) / ${items.length})`, transform: `translateX(${idx * 100}%)` }}
        />
        {items.map((it) => {
          const active = tab === it.key;
          return (
            <button
              key={it.key}
              onClick={() => onChange(it.key)}
              className={`relative z-10 flex-1 flex items-center justify-center gap-2 px-3.5 rounded-[6px] text-[14px] font-semibold tracking-tight leading-none [&>svg]:w-4 [&>svg]:h-4 transition-colors ${
                active ? 'text-white' : 'text-nexdev-muted hover:text-nexdev-text'
              }`}
            >
              {it.icon}
              <span>{it.label}</span>
              {it.count !== undefined && <Pill>{it.count}</Pill>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center justify-center h-[18px] min-w-[18px] px-1.5 rounded-full bg-nexdev-bg border border-nexdev-border-light text-[12px] font-semibold text-nexdev-subtle tabular-nums leading-none">
      {children}
    </span>
  );
}

/* ─── Details Tab ───────────────────────────────────────────── */
function DetailsTab({ hotel, features, mode }: { hotel: Hotel; features: Features; mode: PanelMode }) {
  const { ui } = useLocales();
  const isAdmin = mode === 'admin';
  const setEntrance = () => fetchNui('updateHotel', { id: hotel.id, set_entrance: true });
  const setExit     = () => fetchNui('updateHotel', { id: hotel.id, set_exit: true });
  const teleport    = (c: any) => fetchNui('teleport', c);
  const update      = (patch: Record<string, any>) => fetchNui('updateHotel', { id: hotel.id, ...patch });

  return (
    <div className="space-y-5 max-w-3xl animate-slide-up">
      {/* Coordinates: admin-only — owners can't relocate the physical building. */}
      {isAdmin && (
        <Section title={ui.sec_coordinates} subtitle={ui.sec_coordinates_sub}>
          <div className="grid grid-cols-2 divide-x divide-nexdev-border">
            <CoordRow
              label={ui.coord_entrance} coords={hotel.entrance}
              icon={<FiMapPin className="w-3.5 h-3.5" />}
              primary={{ label: ui.btn_set_position, onClick: setEntrance }}
              secondaryClick={() => teleport(hotel.entrance)}
            />
            <CoordRow
              label={ui.coord_exit} coords={hotel.exit}
              icon={<FiLogOut className="w-3.5 h-3.5" />}
              primary={{ label: ui.btn_set_position, onClick: setExit }}
              secondaryClick={() => teleport(hotel.exit)}
            />
          </div>
        </Section>
      )}

      <Section title={ui.sec_description} subtitle={ui.sec_description_sub}>
        <DescriptionEditor
          description={hotel.description ?? ''}
          image={hotel.image ?? ''}
          roomDescription={hotel.room_description ?? ''}
          roomImage={hotel.room_image ?? ''}
          onSave={(patch) => update(patch)}
        />
      </Section>

      <Section title={ui.sec_blip} subtitle={ui.sec_blip_sub}>
        <BlipEditor blip={hotel.blip ?? null} onSave={(blip) => update({ blip })} />
      </Section>

      <Section title={ui.sec_ped} subtitle={ui.sec_ped_sub}>
        <PedEditor ped={hotel.ped ?? null} onSave={(payload) => update(payload)} />
      </Section>

      {isAdmin && (
        <Section title={features.hotelOwnership ? ui.sec_pricing_interior : ui.sec_interior}>
          <div className="divide-y divide-nexdev-border">
            {features.hotelOwnership && (
              <PricingEditor retailPrice={hotel.retail_price} onSave={(retail_price) => update({ retail_price })} />
            )}
            <InteriorEditor type={hotel.interior_type ?? null} onSave={(interior_type) => update({ interior_type })} />
          </div>
        </Section>
      )}

      {/* Ownership: admin-only — assign owner, set job-lock, clear ownership. */}
      {isAdmin && features.hotelOwnership && (
        <Section title={ui.sec_ownership} subtitle={ui.sec_ownership_sub}>
          <OwnershipEditor hotel={hotel} />
        </Section>
      )}
    </div>
  );
}

/* ─── Ownership editor (admin-only) ─────────────────────────── */
function OwnershipEditor({ hotel }: { hotel: Hotel }) {
  const { ui } = useLocales();
  const [jobName, setJobName] = useState(hotel.job_name ?? '');
  const [targetSource, setTargetSource] = useState('');

  useEffect(() => { setJobName(hotel.job_name ?? ''); }, [hotel.job_name]);

  const owned = !!hotel.owner_identifier;

  const saveJob = () => {
    void fetchNui('setHotelJob', { id: hotel.id, job_name: jobName.trim() });
  };

  const assign = () => {
    const id = Number(targetSource);
    if (!Number.isInteger(id) || id <= 0) return;
    void fetchNui('assignOwner', { id: hotel.id, targetSource: id });
    setTargetSource('');
  };

  const clear = () => {
    void fetchNui('clearOwner', { id: hotel.id });
  };

  return (
    <div className="divide-y divide-nexdev-border">
      {/* Current state banner */}
      <div className="px-4 py-3">
        <div className="rounded-nexdev border border-nexdev-border bg-nexdev-bg px-3.5 py-2.5 text-[14px]">
          {owned ? (
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-white font-semibold truncate">
                  {fmt(ui.own_owned_by, { name: hotel.owner_name ?? ui.own_unknown })}
                </div>
                <div className="text-[12px] text-nexdev-muted font-mono truncate mt-0.5">
                  {hotel.owner_identifier}
                </div>
              </div>
              <button onClick={clear} className="nexdev-btn-danger h-9 px-3 text-[13px] flex-shrink-0">
                {ui.own_clear}
              </button>
            </div>
          ) : (
            <span className="text-nexdev-muted italic">{ui.own_none}</span>
          )}
        </div>
      </div>

      <Row label={ui.own_job_label} hint={fmtJsx(ui.own_job_help, {
        qb: <code className="font-mono">isboss=true</code>,
        esx: <code className="font-mono">grade_name='boss'</code>,
      })}>
        <input
          value={jobName}
          onChange={(e) => setJobName(e.target.value)}
          placeholder={ui.own_job_ph}
          className="nexdev-input w-[190px] font-mono"
        />
        <button onClick={saveJob} disabled={jobName.trim() === (hotel.job_name ?? '')} className="nexdev-btn-primary">
          {ui.btn_save}
        </button>
      </Row>

      {!owned && (
        <Row label={ui.own_assign_label} hint={ui.own_assign_help}>
          <input
            type="number"
            min={1}
            value={targetSource}
            onChange={(e) => setTargetSource(e.target.value)}
            placeholder={ui.own_assign_ph}
            className="nexdev-input w-[110px] text-center font-mono tabular-nums"
          />
          <button
            onClick={assign}
            disabled={!hotel.job_name || !targetSource}
            className="nexdev-btn-primary"
            title={!hotel.job_name ? ui.own_assign_need_job : ''}
          >
            {ui.own_assign_btn}
          </button>
        </Row>
      )}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card overflow-hidden shadow-card">
      <header className="px-4 py-3 border-b border-nexdev-border bg-nexdev-bg flex items-baseline justify-between gap-3">
        <h3 className="nexdev-section-header">{title}</h3>
        {subtitle && <p className="text-[13px] text-nexdev-muted font-normal normal-case tracking-normal truncate">{subtitle}</p>}
      </header>
      {children}
    </section>
  );
}

function CoordRow({ label, coords, icon, primary, secondaryClick }: {
  label: string;
  coords: { x: number; y: number; z: number; heading?: number };
  icon: React.ReactNode;
  primary: { label: string; onClick: () => void };
  secondaryClick: () => void;
}) {
  const { ui } = useLocales();
  return (
    <div className="p-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-[15px] font-medium text-[#c1c2c5]">
        <span className="text-white [&>svg]:w-4 [&>svg]:h-4">{icon}</span>
        {label}
      </div>
      <div className="font-mono text-[14px] text-white tabular-nums">{fmtCoords(coords)}</div>
      <div className="flex gap-2 mt-1">
        <button onClick={primary.onClick} className="nexdev-btn-primary flex-1">
          {primary.label}
        </button>
        <button
          onClick={secondaryClick}
          className="w-11 h-11 rounded-nexdev border border-nexdev-border-light bg-nexdev-elevated hover:bg-nexdev-active flex items-center justify-center text-nexdev-subtle hover:text-white transition-colors shrink-0"
          title={ui.btn_teleport_title}
        >
          <FiNavigation className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

/* ─── Description editor ────────────────────────────────── */
function DescriptionEditor({ description, image, roomDescription, roomImage, onSave }: {
  description: string; image: string; roomDescription: string; roomImage: string;
  onSave: (patch: Record<string, any>) => void;
}) {
  const { ui } = useLocales();
  const [d, setD]   = useState(description);
  const [im, setIm] = useState(image);
  const [rd, setRd] = useState(roomDescription);
  const [ri, setRi] = useState(roomImage);

  // Re-sync when server pushes fresh data
  useEffect(() => { setD(description); }, [description]);
  useEffect(() => { setIm(image); }, [image]);
  useEffect(() => { setRd(roomDescription); }, [roomDescription]);
  useEffect(() => { setRi(roomImage); }, [roomImage]);

  const dirty = d !== description || im !== image || rd !== roomDescription || ri !== roomImage;

  return (
    <div className="divide-y divide-nexdev-border">
      <div className="px-4 py-3">
        <label className="nexdev-label">{ui.lbl_hotel_desc}</label>
        <textarea value={d} onChange={(e) => setD(e.target.value)} className="nexdev-input h-16 py-2 resize-none leading-snug" placeholder={ui.ph_hotel_desc} />
      </div>
      <div className="px-4 py-3">
        <label className="nexdev-label">{ui.lbl_hotel_image}</label>
        <input value={im} onChange={(e) => setIm(e.target.value)} className="nexdev-input" placeholder="https://…" />
      </div>
      <div className="px-4 py-3">
        <label className="nexdev-label">{ui.lbl_room_desc}</label>
        <textarea value={rd} onChange={(e) => setRd(e.target.value)} className="nexdev-input h-16 py-2 resize-none leading-snug" placeholder={ui.ph_room_desc} />
      </div>
      <div className="px-4 py-3">
        <label className="nexdev-label">{ui.lbl_room_image}</label>
        <input value={ri} onChange={(e) => setRi(e.target.value)} className="nexdev-input" placeholder="https://…" />
      </div>
      <div className="px-4 py-3 flex justify-end">
        <button
          onClick={() => onSave({ description: d, image: im, room_description: rd, room_image: ri })}
          disabled={!dirty}
          className="nexdev-btn-primary"
        >
          {dirty ? ui.btn_save_changes : ui.btn_no_changes}
        </button>
      </div>
    </div>
  );
}

/* ─── Blip editor ───────────────────────────────────────── */
type BlipShape = { sprite: number; color: number; scale: number; label: string };

function BlipEditor({ blip, onSave }: { blip: BlipShape | null; onSave: (b: BlipShape | false) => void }) {
  const { ui } = useLocales();
  const [enabled, setEnabled] = useState(!!blip);
  const [sprite,  setSprite]  = useState(blip?.sprite ?? 475);
  const [color,   setColor]   = useState(blip?.color  ?? 13);
  const [scale,   setScale]   = useState(blip?.scale  ?? 0.9);
  const [label,   setLabel]   = useState(blip?.label  ?? '');

  useEffect(() => {
    setEnabled(!!blip);
    if (blip) {
      setSprite(blip.sprite); setColor(blip.color); setScale(blip.scale); setLabel(blip.label);
    }
  }, [blip]);

  const save = () => onSave(enabled ? { sprite, color, scale, label } : false);

  return (
    <div className="divide-y divide-nexdev-border">
      <Row label={ui.blip_show}>
        <Toggle value={enabled} onChange={setEnabled} />
      </Row>

      {enabled && (
        <>
          <Row label={ui.lbl_sprite}>
            <input type="number" value={sprite} onChange={(e) => setSprite(+e.target.value)} className="nexdev-input w-[110px] text-center tabular-nums" />
          </Row>
          <Row label={ui.lbl_color}>
            <input type="number" value={color} onChange={(e) => setColor(+e.target.value)} className="nexdev-input w-[110px] text-center tabular-nums" />
          </Row>
          <Row label={ui.lbl_scale}>
            <input type="number" step="0.1" value={scale} onChange={(e) => setScale(+e.target.value)} className="nexdev-input w-[110px] text-center tabular-nums" />
          </Row>
          <Row label={ui.lbl_label}>
            <input value={label} onChange={(e) => setLabel(e.target.value)} className="nexdev-input w-[220px]" placeholder={ui.ph_blip_label} />
          </Row>
        </>
      )}

      <div className="px-4 py-3 flex justify-end">
        <button onClick={save} className="nexdev-btn-primary">{ui.btn_save}</button>
      </div>
    </div>
  );
}

/* ─── Ped editor ────────────────────────────────────────── */
type PedShape = { hash: number | string; x: number; y: number; z: number; heading: number };

function PedEditor({ ped, onSave }: { ped: PedShape | null; onSave: (payload: any) => void }) {
  const { ui } = useLocales();
  const [enabled, setEnabled] = useState(!!ped);
  const [hash, setHash]       = useState<string>(ped ? String(ped.hash) : 'a_m_y_business_03');

  useEffect(() => {
    setEnabled(!!ped);
    if (ped) setHash(String(ped.hash));
  }, [ped]);

  const save = () => {
    if (!enabled) { onSave({ ped: false }); return; }
    // Try to parse the hash field — accept either model name or numeric hash
    const numeric = /^-?\d+$/.test(hash) ? Number(hash) : null;
    const hashValue: number | string = numeric ?? hash;
    onSave({ ped: { hash: hashValue, x: ped?.x ?? 0, y: ped?.y ?? 0, z: ped?.z ?? 0, heading: ped?.heading ?? 0 } });
  };

  const captureHere = () => {
    const numeric = /^-?\d+$/.test(hash) ? Number(hash) : null;
    const hashValue: number | string = numeric ?? hash;
    onSave({ ped: { hash: hashValue, x: 0, y: 0, z: 0, heading: 0 }, set_ped_position: true });
  };

  return (
    <div className="divide-y divide-nexdev-border">
      <Row label={ui.ped_spawn}>
        <Toggle value={enabled} onChange={setEnabled} />
      </Row>

      {enabled && (
        <>
          <Row label={ui.lbl_ped_model} hint={ped ? fmt(ui.ped_position, {
            coords: `${ped.x.toFixed(1)}, ${ped.y.toFixed(1)}, ${ped.z.toFixed(1)}`,
            heading: ped.heading.toFixed(1),
          }) : undefined}>
            <input value={hash} onChange={(e) => setHash(e.target.value)} className="nexdev-input w-[280px] font-mono text-[14px]" placeholder={ui.ph_ped_model} />
          </Row>
          <div className="px-4 py-3">
            <button onClick={captureHere} className="nexdev-btn w-full">
              <FiMapPin className="w-4 h-4" />
              {ui.btn_set_ped_position}
            </button>
          </div>
        </>
      )}

      <div className="px-4 py-3 flex justify-end">
        <button onClick={save} className="nexdev-btn-primary">{ui.btn_save}</button>
      </div>
    </div>
  );
}

/* ─── Pricing & Interior editors ────────────────────────── */
function PricingEditor({ retailPrice, onSave }: { retailPrice: number; onSave: (price: number) => void }) {
  const { ui } = useLocales();
  const [v, setV] = useState(retailPrice);
  useEffect(() => { setV(retailPrice); }, [retailPrice]);
  return (
    <Row label={ui.lbl_retail_price}>
      <input
        type="number"
        value={v}
        min={0}
        onChange={(e) => setV(+e.target.value)}
        className="nexdev-input w-[140px] text-center tabular-nums"
      />
      <button onClick={() => onSave(v)} disabled={v === retailPrice} className="nexdev-btn-primary">{ui.btn_save}</button>
    </Row>
  );
}

function InteriorEditor({ type, onSave }: { type: 'ipl' | 'mlo' | null; onSave: (t: string) => void }) {
  const { ui } = useLocales();
  const [v, setV] = useState<string>(type ?? '');
  useEffect(() => { setV(type ?? ''); }, [type]);
  return (
    <Row label={ui.lbl_interior_type}>
      <div className="w-[240px]">
        <Dropdown
          value={v}
          onChange={setV}
          options={[
            { value: '', label: ui.opt_none },
            { value: 'mlo', label: ui.opt_mlo },
            { value: 'ipl', label: ui.opt_ipl },
          ]}
        />
      </div>
      <button onClick={() => onSave(v)} disabled={v === (type ?? '')} className="nexdev-btn-primary">{ui.btn_save}</button>
    </Row>
  );
}

/* ─── Rooms Tab ─────────────────────────────────────────────── */
function RoomsTab({ hotel, onAdd, onEdit }: { hotel: Hotel; onAdd: () => void; onEdit: (id: number) => void }) {
  const { ui } = useLocales();
  const grouped = new Map<number, Room[]>();
  for (const r of hotel.rooms) {
    if (!grouped.has(r.floor_number)) grouped.set(r.floor_number, []);
    grouped.get(r.floor_number)!.push(r);
  }
  const floors = Array.from(grouped.keys()).sort((a, b) => a - b);

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="flex items-center justify-between">
        <button onClick={onAdd} className="nexdev-btn-primary">
          <FiPlus className="w-4 h-4" /> {ui.btn_add_room}
        </button>
        <div className="text-[14px] text-nexdev-muted">
          {fmtJsx(ui.rooms_total_across, {
            count: <span className="font-mono tabular-nums text-white">{hotel.rooms.length}</span>,
            floors: <span className="font-mono tabular-nums text-white">{floors.length}</span>,
          })}
        </div>
      </div>

      {floors.length === 0 && (
        <div className="rounded-nexdev border border-dashed border-nexdev-border-light bg-nexdev-surface p-12 text-center">
          <div className="text-[15px] font-medium text-nexdev-subtle">{ui.rooms_empty_title}</div>
          <div className="text-[14px] text-nexdev-muted mt-1">{ui.rooms_empty_sub}</div>
        </div>
      )}

      {floors.map((f) => {
        const rooms = grouped.get(f)!.sort((a, b) => a.room_number - b.room_number);
        return (
          <section key={f} className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card overflow-hidden shadow-card">
            <header className="px-4 py-3 border-b border-nexdev-border bg-nexdev-bg flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <span className="inline-flex items-center justify-center w-7 h-7 rounded-nexdev-sm bg-nexdev-elevated border border-nexdev-border-light font-mono text-[13px] font-bold tabular-nums text-white">
                  {f}
                </span>
                <h3 className="nexdev-section-header">{fmt(ui.floor_title, { floor: f })}</h3>
              </div>
              <span className="text-[13px] text-nexdev-muted font-mono tabular-nums">
                {fmt(ui.rooms_count_badge, { count: rooms.length.toString().padStart(2, '0') })}
              </span>
            </header>
            {/* gap-px + bg-nexdev-border behind = 1px hairlines between cells */}
            <div className="grid grid-cols-3 gap-px bg-nexdev-border">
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
  const { ui } = useLocales();
  return (
    <button
      onClick={onClick}
      className="text-left bg-nexdev-card hover:bg-nexdev-hover transition-colors p-3.5 group"
    >
      <div className="flex items-center justify-between mb-2 gap-2">
        <span className="text-[15px] font-semibold text-white tracking-tight truncate">{room.label}</span>
        <span className="text-[14px] text-white font-semibold font-mono tabular-nums">${room.price}</span>
      </div>
      <div className="font-mono text-[12px] text-nexdev-muted truncate mb-2.5">{fmtCoords(room.entry)}</div>
      <div className="flex items-center gap-1.5 text-nexdev-dim">
        <Pip enabled={!!room.storage}  icon={<FiPackage className="w-3 h-3" />} title={ui.pip_storage} />
        <Pip enabled={!!room.clothing} icon={<FiUser    className="w-3 h-3" />} title={ui.pip_clothing} />
        <Pip enabled={!!room.safe}     icon={<FiLock    className="w-3 h-3" />} title={ui.pip_safe} />
        <Pip enabled={!!room.minibar}  icon={<FiCoffee  className="w-3 h-3" />} title={ui.pip_minibar} />
      </div>
    </button>
  );
}

function Pip({ enabled, icon, title }: { enabled: boolean; icon: React.ReactNode; title: string }) {
  return (
    <span
      title={title}
      className={[
        'inline-flex items-center justify-center w-6 h-6 rounded-nexdev-sm border transition-colors',
        enabled
          ? 'bg-nexdev-active text-white border-nexdev-border-bright'
          : 'bg-nexdev-elevated text-nexdev-dim border-nexdev-border-light',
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
  const { ui } = useLocales();
  const addElevator = () => {
    onAskPrompt(ui.elev_new_title, (name) => {
      void fetchNui('createElevator', { hotelId: hotel.id, name });
    }, {
      label: ui.lbl_name,
      defaultValue: fmt(ui.elev_default_name, { n: hotel.elevators.length + 1 }),
      confirmLabel: ui.btn_create,
    });
  };

  return (
    <div className="space-y-5 animate-slide-up">
      <div className="flex items-center justify-between">
        <button onClick={addElevator} className="nexdev-btn-primary">
          <FiPlus className="w-4 h-4" /> {ui.btn_add_elevator}
        </button>
        <div className="text-[14px] text-nexdev-muted">
          {fmtJsx(ui.elev_count, {
            count: <span className="font-mono tabular-nums text-white">{hotel.elevators.length}</span>,
          })}
        </div>
      </div>

      {hotel.elevators.length === 0 && (
        <div className="rounded-nexdev border border-dashed border-nexdev-border-light bg-nexdev-surface p-12 text-center">
          <div className="text-[15px] font-medium text-nexdev-subtle">{ui.elev_empty_title}</div>
          <div className="text-[14px] text-nexdev-muted mt-1">
            {ui.elev_empty_sub}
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
  const { ui } = useLocales();
  const renameElevator = () => onAskPrompt(ui.elev_rename_title, (name) => {
    if (name === elevator.name) return;
    void fetchNui('updateElevator', { hotelId: hotel.id, elevatorId: elevator.id, name });
  }, { label: ui.lbl_name, defaultValue: elevator.name, confirmLabel: ui.btn_save });

  const deleteElevator = () => onAskConfirm(
    ui.confirm_delete_elev_title,
    fmt(ui.confirm_delete_elev_msg, { name: elevator.name, count: elevator.stops.length }),
    () => fetchNui('deleteElevator', { hotelId: hotel.id, elevatorId: elevator.id }),
    { confirmLabel: ui.btn_delete, danger: true },
  );

  const addStop = () => onAskPrompt(ui.stop_add_title, (label) => {
    void fetchNui('createStop', { hotelId: hotel.id, elevatorId: elevator.id, label });
  }, {
    label: ui.stop_add_label,
    defaultValue: fmt(ui.stop_default_name, { n: elevator.stops.length + 1 }),
    confirmLabel: ui.btn_add,
  });

  return (
    <section className="rounded-nexdev border border-nexdev-border-light bg-nexdev-card overflow-hidden shadow-card">
      <header className="px-4 py-3 border-b border-nexdev-border bg-nexdev-bg flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-7 h-7 rounded-nexdev-sm bg-nexdev-elevated border border-nexdev-border-light text-white">
            <FiArrowUp className="w-3.5 h-3.5" />
          </span>
          <h3 className="text-[14px] font-semibold text-white tracking-tight">{elevator.name}</h3>
          <span className="text-[13px] text-nexdev-muted font-mono tabular-nums">
            {fmt(ui.elev_stops_count, { count: elevator.stops.length.toString().padStart(2, '0') })}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={renameElevator} className="nexdev-btn-ghost p-1.5" title={ui.btn_rename_title}>
            <FiEdit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={deleteElevator} className="nexdev-btn-ghost p-1.5 hover:text-nexdev-danger" title={ui.elev_delete_title}>
            <FiTrash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="divide-y divide-nexdev-border">
        {elevator.stops.length === 0 && (
          <div className="px-4 py-6 text-center text-[14px] text-nexdev-muted italic">
            {ui.stops_empty}
          </div>
        )}
        {elevator.stops.map((stop) => (
          <StopRow key={stop.id} hotel={hotel} elevator={elevator} stop={stop} onAskConfirm={onAskConfirm} onAskPrompt={onAskPrompt} />
        ))}
      </div>

      <footer className="px-4 py-3 border-t border-nexdev-border bg-nexdev-bg">
        <button onClick={addStop} className="nexdev-btn w-full">
          <FiPlus className="w-4 h-4" /> {ui.btn_add_stop_full}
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
  const { ui } = useLocales();
  const rename = () => onAskPrompt(ui.stop_rename_title, (label) => {
    if (label === stop.label) return;
    void fetchNui('updateStop', { hotelId: hotel.id, elevatorId: elevator.id, stopId: stop.id, label });
  }, { label: ui.lbl_label, defaultValue: stop.label, confirmLabel: ui.btn_save });
  const moveHere = () => fetchNui('updateStop', {
    hotelId: hotel.id, elevatorId: elevator.id, stopId: stop.id, set_coords: true,
  });
  const teleport = () => fetchNui('teleport', stop.coords);
  const del = () => onAskConfirm(
    ui.confirm_delete_stop_title,
    fmt(ui.confirm_delete_stop_msg, { stop: stop.label, elevator: elevator.name }),
    () => fetchNui('deleteStop', { hotelId: hotel.id, elevatorId: elevator.id, stopId: stop.id }),
    { confirmLabel: ui.btn_delete, danger: true },
  );

  return (
    <div className="flex items-center gap-3 px-4 py-2.5 min-h-[60px] hover:bg-nexdev-hover transition-colors">
      <span className="font-mono text-[12px] text-nexdev-dim tabular-nums w-6 text-right">{stop.sort_order}</span>
      <div className="flex-1 min-w-0">
        <div className="text-[15px] font-medium text-white tracking-tight truncate">{stop.label}</div>
        <div className="font-mono text-[12px] text-nexdev-muted truncate">
          {fmtCoords(stop.coords)}
        </div>
      </div>
      <button onClick={teleport}  className="nexdev-btn-ghost p-1.5" title={ui.btn_teleport_title}><FiNavigation className="w-3.5 h-3.5" /></button>
      <button onClick={moveHere}  className="nexdev-btn-ghost p-1.5" title={ui.stop_move_title}><FiMapPin    className="w-3.5 h-3.5" /></button>
      <button onClick={rename}    className="nexdev-btn-ghost p-1.5" title={ui.btn_rename_title}><FiEdit2 className="w-3.5 h-3.5" /></button>
      <button onClick={del}       className="nexdev-btn-ghost p-1.5 hover:text-nexdev-danger" title={ui.btn_delete}><FiTrash2 className="w-3.5 h-3.5" /></button>
    </div>
  );
}
