import { useEffect, useState } from 'react';
import type { Hotel, Room, Elevator, ElevatorStop, PanelMode } from '../types';
import { fetchNui } from '../utils/fetchNui';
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

const fmt = (c?: { x: number; y: number; z: number } | null) =>
  c ? `${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}` : '—';

const TAB_ORDER: Tab[] = ['details', 'rooms', 'elevators'];

export function HotelDetail({ hotel, features, mode, onAddRoom, onEditRoom, onAskConfirm, onAskPrompt, onDeleted }: Props) {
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
                <StatChip icon={<FiGrid />} value={`${roomsUp} room${hotel.rooms.length === 1 ? '' : 's'}`} />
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
                <FiTrash2 className="w-3.5 h-3.5" /> Delete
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
  const items: { key: Tab; label: string; icon: React.ReactNode; count?: number }[] = [
    { key: 'details', label: 'Details', icon: <FiHome /> },
    { key: 'rooms', label: 'Rooms', icon: <FiGrid />, count: roomsCount },
    { key: 'elevators', label: 'Elevators', icon: <FiArrowUp />, count: elevatorsCount },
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
  const isAdmin = mode === 'admin';
  const setEntrance = () => fetchNui('updateHotel', { id: hotel.id, set_entrance: true });
  const setExit     = () => fetchNui('updateHotel', { id: hotel.id, set_exit: true });
  const teleport    = (c: any) => fetchNui('teleport', c);
  const update      = (patch: Record<string, any>) => fetchNui('updateHotel', { id: hotel.id, ...patch });

  return (
    <div className="space-y-5 max-w-3xl animate-slide-up">
      {/* Coordinates: admin-only — owners can't relocate the physical building. */}
      {isAdmin && (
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
      )}

      <Section title="Description" subtitle="Player-facing copy for the lobby & rooms.">
        <DescriptionEditor
          description={hotel.description ?? ''}
          image={hotel.image ?? ''}
          roomDescription={hotel.room_description ?? ''}
          roomImage={hotel.room_image ?? ''}
          onSave={(patch) => update(patch)}
        />
      </Section>

      <Section title="Map Blip" subtitle="Toggle, sprite, color, scale.">
        <BlipEditor blip={hotel.blip ?? null} onSave={(blip) => update({ blip })} />
      </Section>

      <Section title="Front-Desk Ped" subtitle="The clerk standing at the front desk.">
        <PedEditor ped={hotel.ped ?? null} onSave={(payload) => update(payload)} />
      </Section>

      {isAdmin && (
        <Section title={features.hotelOwnership ? 'Pricing & Interior' : 'Interior'}>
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
        <Section title="Ownership" subtitle="Lock the hotel to a job code, then assign or clear an owner.">
          <OwnershipEditor hotel={hotel} />
        </Section>
      )}
    </div>
  );
}

/* ─── Ownership editor (admin-only) ─────────────────────────── */
function OwnershipEditor({ hotel }: { hotel: Hotel }) {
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
                Owned by {hotel.owner_name ?? 'Unknown'}
              </div>
              <div className="text-[10px] text-nex-muted font-mono truncate mt-0.5">
                {hotel.owner_identifier}
              </div>
            </div>
            <button onClick={clear} className="nex-btn-danger text-[11px] py-1 px-2.5 flex-shrink-0">
              Clear ownership
            </button>
          </div>
        ) : (
          <span className="text-nex-muted italic">No owner assigned. Set the job lock first, then assign or let a player buy it from the front desk.</span>
        )}
      </div>

      <div>
        <label className="nex-label">Job lock (must exist in your framework)</label>
        <div className="flex gap-2">
          <input
            value={jobName}
            onChange={(e) => setJobName(e.target.value)}
            placeholder="e.g. hotel_opium"
            className="nex-input flex-1 font-mono"
          />
          <button onClick={saveJob} disabled={jobName.trim() === (hotel.job_name ?? '')} className="nex-btn-primary">
            Save
          </button>
        </div>
        <p className="text-[10px] text-nex-muted mt-1.5 leading-relaxed">
          Anyone with this job at the boss grade (qb/qbox: <code className="font-mono">isboss=true</code>, esx:{' '}
          <code className="font-mono">grade_name='boss'</code>) can manage rooms and elevators here. Rent income is paid into the job's society account.
        </p>
      </div>

      {!owned && (
        <div>
          <label className="nex-label">Assign owner directly (server ID)</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              value={targetSource}
              onChange={(e) => setTargetSource(e.target.value)}
              placeholder="e.g. 12"
              className="nex-input flex-1 font-mono tabular-nums"
            />
            <button
              onClick={assign}
              disabled={!hotel.job_name || !targetSource}
              className="nex-btn-primary"
              title={!hotel.job_name ? 'Set a job lock first' : ''}
            >
              Assign
            </button>
          </div>
          <p className="text-[10px] text-nex-muted mt-1.5">
            Skips the retail-price charge. Player must be online.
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
  return (
    <div className="p-4 flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-[11px] font-semibold text-nex-muted">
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

/* ─── Description editor ────────────────────────────────── */
function DescriptionEditor({ description, image, roomDescription, roomImage, onSave }: {
  description: string; image: string; roomDescription: string; roomImage: string;
  onSave: (patch: Record<string, any>) => void;
}) {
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
        <label className="nex-label">Hotel description</label>
        <textarea value={d} onChange={(e) => setD(e.target.value)} className="nex-input h-16 resize-none" placeholder="Shown in the lobby UI" />
      </div>
      <div>
        <label className="nex-label">Hotel image URL</label>
        <input value={im} onChange={(e) => setIm(e.target.value)} className="nex-input" placeholder="https://…" />
      </div>
      <div>
        <label className="nex-label">Default room description</label>
        <textarea value={rd} onChange={(e) => setRd(e.target.value)} className="nex-input h-16 resize-none" placeholder="Shown in the room rental UI" />
      </div>
      <div>
        <label className="nex-label">Default room image URL</label>
        <input value={ri} onChange={(e) => setRi(e.target.value)} className="nex-input" placeholder="https://…" />
      </div>
      <div className="flex justify-end pt-1">
        <button
          onClick={() => onSave({ description: d, image: im, room_description: rd, room_image: ri })}
          disabled={!dirty}
          className="nex-btn-primary"
        >
          {dirty ? 'Save changes' : 'No changes'}
        </button>
      </div>
    </div>
  );
}

/* ─── Blip editor ───────────────────────────────────────── */
type BlipShape = { sprite: number; color: number; scale: number; label: string };

function BlipEditor({ blip, onSave }: { blip: BlipShape | null; onSave: (b: BlipShape | false) => void }) {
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
        <span className="text-[12px] text-nex-text">Show map blip for this hotel</span>
      </label>

      {enabled && (
        <div className="grid grid-cols-2 gap-3 pl-6 animate-fade-in">
          <div>
            <label className="nex-label">Sprite</label>
            <input type="number" value={sprite} onChange={(e) => setSprite(+e.target.value)} className="nex-input tabular-nums" />
          </div>
          <div>
            <label className="nex-label">Color</label>
            <input type="number" value={color} onChange={(e) => setColor(+e.target.value)} className="nex-input tabular-nums" />
          </div>
          <div>
            <label className="nex-label">Scale</label>
            <input type="number" step="0.1" value={scale} onChange={(e) => setScale(+e.target.value)} className="nex-input tabular-nums" />
          </div>
          <div>
            <label className="nex-label">Label</label>
            <input value={label} onChange={(e) => setLabel(e.target.value)} className="nex-input" placeholder="Blip name on minimap" />
          </div>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button onClick={save} className="nex-btn-primary">Save</button>
      </div>
    </div>
  );
}

/* ─── Ped editor ────────────────────────────────────────── */
type PedShape = { hash: number | string; x: number; y: number; z: number; heading: number };

function PedEditor({ ped, onSave }: { ped: PedShape | null; onSave: (payload: any) => void }) {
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
        <span className="text-[12px] text-nex-text">Spawn a ped at the front desk</span>
      </label>

      {enabled && (
        <div className="space-y-3 pl-6 animate-fade-in">
          <div>
            <label className="nex-label">Model name or hash</label>
            <input value={hash} onChange={(e) => setHash(e.target.value)} className="nex-input font-mono" placeholder="a_m_y_business_03 or 852849614" />
          </div>
          {ped && (
            <div className="rounded-nex-sm bg-nex-bg/50 px-3 py-2 text-[11px] text-nex-muted font-mono">
              Position: {ped.x.toFixed(1)}, {ped.y.toFixed(1)}, {ped.z.toFixed(1)} · heading {ped.heading.toFixed(1)}
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={captureHere} className="nex-btn flex-1 text-[12px]">
              <FiMapPin className="w-3.5 h-3.5" />
              Set position to mine
            </button>
          </div>
        </div>
      )}

      <div className="flex justify-end pt-1">
        <button onClick={save} className="nex-btn-primary">Save</button>
      </div>
    </div>
  );
}

/* ─── Pricing & Interior editors ────────────────────────── */
function PricingEditor({ retailPrice, onSave }: { retailPrice: number; onSave: (price: number) => void }) {
  const [v, setV] = useState(retailPrice);
  useEffect(() => { setV(retailPrice); }, [retailPrice]);
  return (
    <div className="p-4 space-y-2.5">
      <label className="nex-label">Retail price (purchase cost for hotel ownership)</label>
      <div className="flex gap-2">
        <input
          type="number"
          value={v}
          min={0}
          onChange={(e) => setV(+e.target.value)}
          className="nex-input flex-1 tabular-nums"
        />
        <button onClick={() => onSave(v)} disabled={v === retailPrice} className="nex-btn-primary">Save</button>
      </div>
    </div>
  );
}

function InteriorEditor({ type, onSave }: { type: 'ipl' | 'mlo' | null; onSave: (t: string) => void }) {
  const [v, setV] = useState<string>(type ?? '');
  useEffect(() => { setV(type ?? ''); }, [type]);
  return (
    <div className="p-4 space-y-2.5">
      <label className="nex-label">Interior type</label>
      <div className="flex gap-2">
        <select value={v} onChange={(e) => setV(e.target.value)} className="nex-input flex-1">
          <option value="">— None —</option>
          <option value="mlo">MLO (always loaded)</option>
          <option value="ipl">IPL (loaded per-room)</option>
        </select>
        <button onClick={() => onSave(v)} disabled={v === (type ?? '')} className="nex-btn-primary">Save</button>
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
