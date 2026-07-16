import { useEffect, useState } from 'react';
import type { Hotel, Room, Elevator, ElevatorStop, PanelMode } from '../types';
import { fetchNui } from '../utils/fetchNui';
import { useLocales, fmt, fmtJsx } from '../providers/LocaleProvider';
import { motion, AnimatePresence } from 'framer-motion';
import { slideVariants, spring, useCountUp } from '../utils/motion';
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

  const roomsUp = useCountUp(hotel.rooms.length, 650);
  const priceUp = useCountUp(hotel.retail_price || 0, 700);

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
      {/* ── Cinematic hero header ── */}
      <div className="relative shrink-0 h-[182px] overflow-hidden">
        {hotel.image ? (
          <motion.img
            key={hotel.image}
            src={hotel.image} alt=""
            initial={{ scale: 1.14, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
            className="absolute inset-0 w-full h-full object-cover"
          />
        ) : (
          <div className="absolute inset-0" style={{ background: 'linear-gradient(135deg, rgb(var(--nex-accent-rgb) / 0.22), transparent 60%)' }} />
        )}
        <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(8,8,11,0.32) 0%, rgba(8,8,11,0.68) 52%, rgba(11,11,15,0.97) 100%)' }} />
        <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 70% 130% at 0% 0%, rgb(var(--nex-accent-rgb) / 0.20), transparent 55%)' }} />

        <div className="relative h-full flex flex-col justify-end px-7 pb-4">
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0 flex-1">
              {renaming ? (
                <input
                  autoFocus value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={renameSubmit}
                  onKeyDown={(e) => e.key === 'Enter' ? renameSubmit() : e.key === 'Escape' && setRenaming(false)}
                  className="nex-input text-lg font-bold max-w-md"
                />
              ) : (
                <div className="flex items-center gap-2 group">
                  <motion.h2
                    initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                    className="text-[28px] font-extrabold text-white truncate tracking-tight leading-none"
                    style={{ textShadow: '0 2px 18px rgba(0,0,0,0.55)' }}
                  >
                    {hotel.name}
                  </motion.h2>
                  <button onClick={() => setRenaming(true)} className="nex-btn-ghost p-1.5 opacity-0 group-hover:opacity-100 transition-opacity">
                    <FiEdit2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              <motion.div
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.12, duration: 0.4 }}
                className="mt-3 flex flex-wrap items-center gap-2"
              >
                <StatChip icon={<FiGrid />} value={fmt(ui.mgmt_rooms_count, { count: roomsUp })} />
                {hotel.interior_type && <StatChip icon={<FiTag />} value={hotel.interior_type.toUpperCase()} />}
                {features.hotelOwnership && hotel.retail_price > 0 && (
                  <StatChip icon={<FiDollarSign />} value={`$${priceUp.toLocaleString()}`} />
                )}
                {features.hotelOwnership && hotel.owner_name && <StatChip icon={<FiUser />} value={hotel.owner_name} accent />}
                {features.hotelOwnership && hotel.job_name && <StatChip icon={<FiBriefcase />} value={hotel.job_name} accent />}
                <span className="text-[10px] text-nex-dim font-mono tabular-nums ml-0.5">#{hotel.id}</span>
              </motion.div>
            </div>

            {!isOwner && (
              <motion.button
                whileHover={{ y: -2 }} whileTap={{ scale: 0.96 }} transition={spring}
                onClick={requestDelete} className="nex-btn-danger shrink-0"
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
    <span className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[11px] font-semibold border [&>svg]:w-3 [&>svg]:h-3 ${
      accent ? 'text-nex-bright border-white/25 bg-white/[0.08]' : 'text-nex-subtle border-nex-border bg-black/35'
    }`}>
      <span className="text-nex-accent-soft inline-flex [&>svg]:w-3 [&>svg]:h-3">{icon}</span>
      {value}
    </span>
  );
}

/* ─── Animated tab indicator ────────────────────────────────── */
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
  return (
    <div className="px-7 pt-4 pb-3">
      <div className="inline-flex items-center gap-1 p-1 rounded-[13px] bg-black/35 border border-nex-border">
        {items.map((it) => {
          const active = tab === it.key;
          return (
            <button
              key={it.key}
              onClick={() => onChange(it.key)}
              className="relative px-3.5 py-1.5 rounded-[10px] text-[13px] font-semibold tracking-tight"
            >
              {active && (
                <motion.span
                  layoutId="tab-pill"
                  transition={{ type: 'spring', stiffness: 500, damping: 40 }}
                  className="absolute inset-0 rounded-[10px] border border-white/15"
                  style={{
                    background: 'linear-gradient(180deg, rgb(var(--nex-accent-rgb) / 0.16), rgb(var(--nex-accent-rgb) / 0.05))',
                    boxShadow: '0 0 0 1px rgb(var(--nex-accent-rgb) / 0.22), 0 6px 18px -8px rgb(var(--nex-accent-rgb) / 0.5)',
                  }}
                />
              )}
              <span className={`relative z-10 inline-flex items-center gap-2 [&>svg]:w-3.5 [&>svg]:h-3.5 ${active ? 'text-nex-bright' : 'text-nex-muted hover:text-nex-text'}`}>
                <span className={active ? 'text-nex-accent-soft inline-flex' : 'inline-flex'}>{it.icon}</span>
                {it.label}
                {it.count !== undefined && <Pill>{it.count}</Pill>}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Pill({ children }: { children: React.ReactNode }) {
  return (
    <span className="ml-1 px-1.5 py-px rounded-full bg-black/40 border border-nex-border text-[10px] font-semibold text-nex-subtle tabular-nums">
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
          <div className="grid grid-cols-2 divide-x divide-nex-border">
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
          <div className={features.hotelOwnership ? 'grid grid-cols-2 divide-x divide-nex-border' : ''}>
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
    <div className="p-4 space-y-4">
      {/* Current state banner */}
      <div className="rounded-nex-sm border border-nex-border bg-nex-bg/50 px-3 py-2.5 text-[12px]">
        {owned ? (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-nex-bright font-semibold truncate">
                {fmt(ui.own_owned_by, { name: hotel.owner_name ?? ui.own_unknown })}
              </div>
              <div className="text-[10px] text-nex-muted font-mono truncate mt-0.5">
                {hotel.owner_identifier}
              </div>
            </div>
            <button onClick={clear} className="nex-btn-danger text-[11px] py-1 px-2.5 flex-shrink-0">
              {ui.own_clear}
            </button>
          </div>
        ) : (
          <span className="text-nex-muted italic">{ui.own_none}</span>
        )}
      </div>

      <div>
        <label className="nex-label">{ui.own_job_label}</label>
        <div className="flex gap-2">
          <input
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
            placeholder={ui.own_job_ph}
            className="nex-input flex-1 font-mono"
          />
          <button onClick={saveJob} disabled={jobName.trim() === (hotel.job_name ?? '')} className="nex-btn-primary">
            {ui.btn_save}
          </button>
        </div>
        <p className="text-[10px] text-nex-muted mt-1.5 leading-relaxed">
          {fmtJsx(ui.own_job_help, {
            qb: <code className="font-mono">isboss=true</code>,
            esx: <code className="font-mono">grade_name='boss'</code>,
          })}
        </p>
      </div>

      {!owned && (
        <div>
          <label className="nex-label">{ui.own_assign_label}</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={targetSource}
              onChange={(e) => setTargetSource(e.target.value)}
              placeholder={ui.own_assign_ph}
              className="nex-input flex-1 font-mono tabular-nums"
            />
            <button
              onClick={assign}
              disabled={!hotel.job_name || !targetSource}
              className="nex-btn-primary"
              title={!hotel.job_name ? ui.own_assign_need_job : ''}
            >
              {ui.own_assign_btn}
            </button>
          </div>
          <p className="text-[10px] text-nex-muted mt-1.5">
            {ui.own_assign_help}
          </p>
        </div>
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
      <div className="flex items-center gap-2 text-[11px] font-semibold text-nex-muted">
        <span className="text-nex-bright">{icon}</span>
        {label}
      </div>
      <div className="font-mono text-[13px] text-nex-bright tabular-nums">{fmtCoords(coords)}</div>
      <div className="flex gap-2 mt-1">
        <button onClick={primary.onClick} className="nex-btn-primary flex-1 text-[12px] py-1.5">
          {primary.label}
        </button>
        <button onClick={secondaryClick} className="nex-btn-ghost px-3 text-[12px]" title={ui.btn_teleport_title}>
          <FiNavigation className="w-3.5 h-3.5" />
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
    <div className="p-4 space-y-3">
      <div>
        <label className="nex-label">{ui.lbl_hotel_desc}</label>
        <textarea value={d} onChange={(e) => setD(e.target.value)} className="nex-input h-16 resize-none" placeholder={ui.ph_hotel_desc} />
      </div>
      <div>
        <label className="nex-label">{ui.lbl_hotel_image}</label>
        <input value={im} onChange={(e) => setIm(e.target.value)} className="nex-input" placeholder="https://…" />
      </div>
      <div>
        <label className="nex-label">{ui.lbl_room_desc}</label>
        <textarea value={rd} onChange={(e) => setRd(e.target.value)} className="nex-input h-16 resize-none" placeholder={ui.ph_room_desc} />
      </div>
      <div>
        <label className="nex-label">{ui.lbl_room_image}</label>
        <input value={ri} onChange={(e) => setRi(e.target.value)} className="nex-input" placeholder="https://…" />
      </div>
      <div className="flex justify-end pt-1">
        <button
          onClick={() => onSave({ description: d, image: im, room_description: rd, room_image: ri })}
          disabled={!dirty}
          className="nex-btn-primary"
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
    <div className="p-4 space-y-3">
      <label className="flex items-center gap-2.5 cursor-pointer">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span className="text-[12px] text-nex-text">{ui.blip_show}</span>
      </label>

      {enabled && (
        <div className="grid grid-cols-2 gap-3 pl-6 animate-fade-in">
          <div>
            <label className="nex-label">{ui.lbl_sprite}</label>
            <input type="number" value={sprite} onChange={(e) => setSprite(+e.target.value)} className="nex-input tabular-nums" />
          </div>
          <div>
            <label className="nex-label">{ui.lbl_color}</label>
            <input type="number" value={color} onChange={(e) => setColor(+e.target.value)} className="nex-input tabular-nums" />
          </div>
          <div>
            <label className="nex-label">{ui.lbl_scale}</label>
            <input type="number" step="0.1" value={scale} onChange={(e) => setScale(+e.target.value)} className="nex-input tabular-nums" />
          </div>
          <div>
            <label className="nex-label">{ui.lbl_label}</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} className="nex-input" placeholder={ui.ph_blip_label} />
          </div>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button onClick={save} className="nex-btn-primary">{ui.btn_save}</button>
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
    <div className="p-4 space-y-3">
      <label className="flex items-center gap-2.5 cursor-pointer">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
        <span className="text-[12px] text-nex-text">{ui.ped_spawn}</span>
      </label>

      {enabled && (
        <div className="space-y-3 pl-6 animate-fade-in">
          <div>
            <label className="nex-label">{ui.lbl_ped_model}</label>
            <input value={hash} onChange={(e) => setHash(e.target.value)} className="nex-input font-mono" placeholder={ui.ph_ped_model} />
          </div>
          {ped && (
            <div className="rounded-nex-sm bg-nex-bg/50 px-3 py-2 text-[11px] text-nex-muted font-mono">
              {fmt(ui.ped_position, {
                coords: `${ped.x.toFixed(1)}, ${ped.y.toFixed(1)}, ${ped.z.toFixed(1)}`,
                heading: ped.heading.toFixed(1),
              })}
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={captureHere} className="nex-btn flex-1 text-[12px]">
              <FiMapPin className="w-3.5 h-3.5" />
              {ui.btn_set_ped_position}
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button onClick={save} className="nex-btn-primary">{ui.btn_save}</button>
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
    <div className="p-4 space-y-2.5">
      <label className="nex-label">{ui.lbl_retail_price}</label>
      <div className="flex gap-2">
        <input
          type="number"
          value={v}
          min={0}
          onChange={(e) => setV(+e.target.value)}
          className="nex-input flex-1 tabular-nums"
        />
        <button onClick={() => onSave(v)} disabled={v === retailPrice} className="nex-btn-primary">{ui.btn_save}</button>
      </div>
    </div>
  );
}

function InteriorEditor({ type, onSave }: { type: 'ipl' | 'mlo' | null; onSave: (t: string) => void }) {
  const { ui } = useLocales();
  const [v, setV] = useState<string>(type ?? '');
  useEffect(() => { setV(type ?? ''); }, [type]);
  return (
    <div className="p-4 space-y-2.5">
      <label className="nex-label">{ui.lbl_interior_type}</label>
      <div className="flex gap-2">
        <select value={v} onChange={(e) => setV(e.target.value)} className="nex-input flex-1">
          <option value="">{ui.opt_none}</option>
          <option value="mlo">{ui.opt_mlo}</option>
          <option value="ipl">{ui.opt_ipl}</option>
        </select>
        <button onClick={() => onSave(v)} disabled={v === (type ?? '')} className="nex-btn-primary">{ui.btn_save}</button>
      </div>
    </div>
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
        <button onClick={onAdd} className="nex-btn-primary">
          <FiPlus className="w-4 h-4" /> {ui.btn_add_room}
        </button>
        <div className="text-[11px] text-nex-muted">
          {fmtJsx(ui.rooms_total_across, {
            count: <span className="font-mono tabular-nums text-nex-bright">{hotel.rooms.length}</span>,
            floors: <span className="font-mono tabular-nums text-nex-bright">{floors.length}</span>,
          })}
        </div>
      </div>

      {floors.length === 0 && (
        <div className="rounded-nex border border-dashed border-nex-border bg-nex-card/40 p-12 text-center">
          <div className="text-sm text-nex-subtle">{ui.rooms_empty_title}</div>
          <div className="text-[12px] text-nex-muted mt-1">{ui.rooms_empty_sub}</div>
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
                <h3 className="nex-section-header">{fmt(ui.floor_title, { floor: f })}</h3>
              </div>
              <span className="text-[10px] text-nex-muted font-mono tabular-nums">
                {fmt(ui.rooms_count_badge, { count: rooms.length.toString().padStart(2, '0') })}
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
  const { ui } = useLocales();
  return (
    <button
      onClick={onClick}
      className="text-left bg-nex-card hover:bg-nex-elevated transition-colors p-3.5 group"
    >
      <div className="flex items-center justify-between mb-2 gap-2">
        <span className="text-[13px] font-semibold text-nex-bright tracking-tight truncate">{room.label}</span>
        <span className="text-[12px] text-nex-bright font-semibold font-mono tabular-nums">${room.price}</span>
      </div>
      <div className="font-mono text-[10px] text-nex-muted truncate mb-2.5">{fmtCoords(room.entry)}</div>
      <div className="flex items-center gap-1.5 text-nex-dim">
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
        <button onClick={addElevator} className="nex-btn-primary">
          <FiPlus className="w-4 h-4" /> {ui.btn_add_elevator}
        </button>
        <div className="text-[11px] text-nex-muted">
          {fmtJsx(ui.elev_count, {
            count: <span className="font-mono tabular-nums text-nex-bright">{hotel.elevators.length}</span>,
          })}
        </div>
      </div>

      {hotel.elevators.length === 0 && (
        <div className="rounded-nex border border-dashed border-nex-border bg-nex-card/40 p-12 text-center">
          <div className="text-sm text-nex-subtle">{ui.elev_empty_title}</div>
          <div className="text-[12px] text-nex-muted mt-1">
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
    <section className="rounded-nex border border-nex-border bg-nex-card overflow-hidden shadow-card">
      <header className="px-4 py-2.5 border-b border-nex-border bg-nex-bg/50 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white/5 border border-nex-border text-nex-bright">
            <FiArrowUp className="w-3 h-3" />
          </span>
          <h3 className="text-[12px] font-semibold text-nex-bright tracking-tight">{elevator.name}</h3>
          <span className="text-[10px] text-nex-muted font-mono tabular-nums">
            {fmt(ui.elev_stops_count, { count: elevator.stops.length.toString().padStart(2, '0') })}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={renameElevator} className="nex-btn-ghost p-1.5" title={ui.btn_rename_title}>
            <FiEdit2 className="w-3.5 h-3.5" />
          </button>
          <button onClick={deleteElevator} className="nex-btn-ghost p-1.5 hover:text-nex-danger" title={ui.elev_delete_title}>
            <FiTrash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      <div className="divide-y divide-nex-border">
        {elevator.stops.length === 0 && (
          <div className="px-4 py-6 text-center text-[12px] text-nex-muted italic">
            {ui.stops_empty}
          </div>
        )}
        {elevator.stops.map((stop) => (
          <StopRow key={stop.id} hotel={hotel} elevator={elevator} stop={stop} onAskConfirm={onAskConfirm} onAskPrompt={onAskPrompt} />
        ))}
      </div>

      <footer className="px-4 py-2.5 border-t border-nex-border bg-nex-bg/30">
        <button onClick={addStop} className="nex-btn w-full text-[12px]">
          <FiPlus className="w-3.5 h-3.5" /> {ui.btn_add_stop_full}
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
    <div className="flex items-center gap-3 px-4 py-2.5 hover:bg-white/[0.02]">
      <span className="font-mono text-[10px] text-nex-dim tabular-nums w-6 text-right">{stop.sort_order}</span>
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-nex-bright tracking-tight truncate">{stop.label}</div>
        <div className="font-mono text-[10px] text-nex-muted truncate">
          {fmtCoords(stop.coords)}
        </div>
      </div>
      <button onClick={teleport}  className="nex-btn-ghost p-1.5" title={ui.btn_teleport_title}><FiNavigation className="w-3.5 h-3.5" /></button>
      <button onClick={moveHere}  className="nex-btn-ghost p-1.5" title={ui.stop_move_title}><FiMapPin    className="w-3.5 h-3.5" /></button>
      <button onClick={rename}    className="nex-btn-ghost p-1.5" title={ui.btn_rename_title}><FiEdit2 className="w-3.5 h-3.5" /></button>
      <button onClick={del}       className="nex-btn-ghost p-1.5 hover:text-nex-danger" title={ui.btn_delete}><FiTrash2 className="w-3.5 h-3.5" /></button>
    </div>
  );
}
