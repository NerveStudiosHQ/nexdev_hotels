import type { Hotel, PanelMode } from '../types';
import { FiPlus, FiX, FiHome, FiChevronRight } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { spring, fadeUp, staggerContainer } from '../utils/motion';
import { useLocales, fmt } from '../providers/LocaleProvider';

interface Props {
  hotels: Hotel[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onCreate: () => void;
  onClose: () => void;
  mode: PanelMode;
}

export function Sidebar({ hotels, selectedId, onSelect, onCreate, onClose, mode }: Props) {
  const { ui } = useLocales();
  const isOwner = mode === 'owner';
  return (
    <aside className="w-[326px] flex flex-col relative bg-black/25 border-r border-nex-border">
      <header className="px-5 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <motion.div
            initial={{ scale: 0.6, opacity: 0, rotate: -12 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={spring}
            className="w-10 h-10 rounded-[12px] bg-gradient-accent flex items-center justify-center shadow-glow-accent"
          >
            <FiHome className="w-[18px] h-[18px] text-accent-fg" />
          </motion.div>
          <div>
            <h1 className="text-[14px] font-bold text-nex-bright tracking-tight leading-none">{ui.mgmt_title}</h1>
            <p className="text-[11px] text-nex-muted mt-1.5">{isOwner ? ui.mgmt_subtitle_owner : ui.mgmt_subtitle_admin}</p>
          </div>
        </div>
        <motion.button
          whileHover={{ rotate: 90 }} whileTap={{ scale: 0.9 }} transition={spring}
          onClick={onClose} className="nex-btn-ghost p-2" title={ui.mgmt_close_title}
        >
          <FiX className="w-4 h-4" />
        </motion.button>
      </header>

      <div className="px-5 pb-2.5 flex items-center justify-between">
        <h2 className="nex-section-header">{ui.mgmt_properties}</h2>
        <span className="text-[10px] text-nex-subtle font-semibold tabular-nums bg-white/[0.06] border border-nex-border rounded-full px-2 py-0.5">
          {hotels.length}
        </span>
      </div>

      <motion.nav
        variants={staggerContainer(0.05, 0.05)}
        initial="hidden"
        animate="show"
        className="flex-1 overflow-y-auto px-3 pb-3 space-y-2"
      >
        {hotels.length === 0 && (
          <div className="text-center py-14 px-6">
            <div className="text-[12px] text-nex-muted leading-relaxed">
              {ui.mgmt_no_properties}
              <div className="text-nex-dim mt-1 text-[11px]">{ui.mgmt_no_properties_sub}</div>
            </div>
          </div>
        )}

        {hotels.map((h) => {
          const active = h.id === selectedId;
          return (
            <motion.button
              key={h.id}
              variants={fadeUp}
              onClick={() => onSelect(h.id)}
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.98 }}
              transition={spring}
              className={`group relative w-full text-left rounded-nex p-2.5 flex items-center gap-3 overflow-hidden border transition-colors duration-200 ${
                active ? 'border-transparent' : 'border-nex-border hover:border-nex-border-light bg-white/[0.015] hover:bg-white/[0.04]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId="nav-active"
                  transition={{ type: 'spring', stiffness: 480, damping: 38 }}
                  className="absolute inset-0 rounded-nex border border-white/25"
                  style={{
                    background: 'linear-gradient(120deg, rgb(var(--nex-accent-rgb) / 0.16), rgb(var(--nex-accent-rgb) / 0.04))',
                    boxShadow: '0 0 0 1px rgb(var(--nex-accent-rgb) / 0.25), 0 10px 28px -14px rgb(var(--nex-accent-rgb) / 0.6)',
                  }}
                />
              )}

              {/* thumbnail */}
              <span className="relative z-10 flex-shrink-0 w-11 h-11 rounded-[10px] overflow-hidden border border-nex-border bg-nex-elevated flex items-center justify-center">
                {h.image ? (
                  <img src={h.image} alt="" className="w-full h-full object-cover" />
                ) : (
                  <FiHome className={`w-4 h-4 ${active ? 'text-nex-bright' : 'text-nex-muted'}`} />
                )}
              </span>

              <div className="relative z-10 flex-1 min-w-0">
                <div className={`text-[13px] font-semibold truncate ${active ? 'text-nex-bright' : 'text-nex-text'}`}>
                  {h.name}
                </div>
                <div className="text-[11px] text-nex-muted mt-0.5 flex items-center gap-2">
                  <span>{fmt(ui.mgmt_rooms_count, { count: h.rooms.length })}</span>
                  {h.interior_type && (<>
                    <span className="w-0.5 h-0.5 rounded-full bg-nex-dim" />
                    <span className="uppercase tracking-[0.06em] font-semibold text-nex-subtle">{h.interior_type}</span>
                  </>)}
                </div>
              </div>

              <FiChevronRight
                className={`relative z-10 w-4 h-4 transition-all ${
                  active ? 'text-nex-bright translate-x-0.5' : 'text-nex-dim opacity-0 group-hover:opacity-100'
                }`}
              />
            </motion.button>
          );
        })}
      </motion.nav>

      {!isOwner && (
        <footer className="p-3 border-t border-nex-border">
          <motion.button
            whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} transition={spring}
            onClick={onCreate} className="nex-btn-primary w-full py-2.5"
          >
            <FiPlus className="w-4 h-4" />
            {ui.mgmt_create_hotel}
          </motion.button>
        </footer>
      )}
    </aside>
  );
}
