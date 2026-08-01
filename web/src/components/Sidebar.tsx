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
    <aside className="w-[326px] flex flex-col relative bg-nexdev-bg border-r border-nexdev-border rounded-l-[12px]">
      <header className="px-5 pt-5 pb-4 flex items-center justify-between border-b border-nexdev-border">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-nexdev bg-white border border-white flex items-center justify-center">
            <FiHome className="w-[18px] h-[18px] text-accent-fg" />
          </div>
          <div>
            <h1 className="text-[17px] font-bold text-white tracking-tight leading-tight">{ui.mgmt_title}</h1>
            <p className="text-[13px] text-nexdev-muted mt-0.5">{isOwner ? ui.mgmt_subtitle_owner : ui.mgmt_subtitle_admin}</p>
          </div>
        </div>
        <motion.button
          whileTap={{ scale: 0.9 }} transition={spring}
          onClick={onClose}
          className="w-11 h-11 rounded-nexdev border border-nexdev-border-light bg-nexdev-card hover:bg-nexdev-hover hover:border-nexdev-border-bright flex items-center justify-center text-nexdev-muted hover:text-white transition-colors"
          title={ui.mgmt_close_title}
        >
          <FiX className="w-4 h-4" />
        </motion.button>
      </header>

      <div className="px-5 pt-4 pb-2.5 flex items-center justify-between">
        <h2 className="nexdev-section-header">{ui.mgmt_properties}</h2>
        <span className="text-[12px] text-nexdev-subtle font-semibold tabular-nums bg-nexdev-card border border-nexdev-border-light rounded-full px-2 py-0.5">
          {hotels.length}
        </span>
      </div>

      <motion.nav
        variants={staggerContainer(0.02, 0)}
        initial="hidden"
        animate="show"
        className="flex-1 overflow-y-auto px-3 pb-3 space-y-2"
      >
        {hotels.length === 0 && (
          <div className="text-center py-14 px-6">
            <div className="text-[14px] text-nexdev-muted leading-relaxed">
              {ui.mgmt_no_properties}
              <div className="text-nexdev-dim mt-1 text-[13px]">{ui.mgmt_no_properties_sub}</div>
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
              whileTap={{ scale: 0.98 }}
              transition={spring}
              className={`group relative w-full text-left rounded-nexdev p-2.5 flex items-center gap-3 overflow-hidden border transition-colors duration-200 ${
                active
                  ? 'bg-nexdev-hover border-nexdev-border-bright'
                  : 'bg-nexdev-card border-nexdev-border-light hover:bg-nexdev-hover hover:border-nexdev-border-bright'
              }`}
            >
              {/* thumbnail */}
              <span className="relative z-10 flex-shrink-0 w-12 h-12 rounded-nexdev overflow-hidden border border-nexdev-border bg-nexdev-bg flex items-center justify-center">
                {h.image ? (
                  <img src={h.image} alt="" className="w-full h-full object-cover" />
                ) : (
                  <FiHome className={`w-4 h-4 ${active ? 'text-nexdev-bright' : 'text-nexdev-muted'}`} />
                )}
              </span>

              <div className="relative z-10 flex-1 min-w-0">
                <div className={`text-[15px] font-semibold truncate ${active ? 'text-white' : 'text-nexdev-text'}`}>
                  {h.name}
                </div>
                <div className="text-[13px] text-nexdev-muted mt-0.5 flex items-center gap-2">
                  <span>{fmt(ui.mgmt_rooms_count, { count: h.rooms.length })}</span>
                  {h.interior_type && (<>
                    <span className="w-1 h-1 rounded-full bg-nexdev-dim" />
                    <span className="uppercase tracking-[0.06em] font-semibold text-nexdev-subtle">{h.interior_type}</span>
                  </>)}
                </div>
              </div>

              <FiChevronRight
                className={`relative z-10 w-4 h-4 transition-all ${
                  active ? 'text-white translate-x-0.5' : 'text-nexdev-dim opacity-0 group-hover:opacity-100'
                }`}
              />
            </motion.button>
          );
        })}
      </motion.nav>

      {!isOwner && (
        <footer className="p-3 border-t border-nexdev-border">
          <motion.button
            whileTap={{ scale: 0.98 }} transition={spring}
            onClick={onCreate} className="nexdev-btn-primary w-full py-2.5"
          >
            <FiPlus className="w-4 h-4" />
            {ui.mgmt_create_hotel}
          </motion.button>
        </footer>
      )}
    </aside>
  );
}
