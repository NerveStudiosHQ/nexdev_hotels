import type { Hotel, PanelMode } from '../types';
import { FiPlus, FiX, FiHome, FiChevronRight } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { spring } from '../utils/motion';

interface Props {
  hotels: Hotel[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onCreate: () => void;
  onClose: () => void;
  mode: PanelMode;
}

export function Sidebar({ hotels, selectedId, onSelect, onCreate, onClose, mode }: Props) {
  const isOwner = mode === 'owner';
  return (
    <aside className="w-[300px] flex flex-col border-r border-nex-border bg-nex-bg/60 relative">
      <div className="absolute right-0 top-0 bottom-0 w-px bg-gradient-to-b from-transparent via-nex-border-light to-transparent pointer-events-none" />

      <header className="px-5 py-4 border-b border-nex-border flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-nex bg-gradient-accent flex items-center justify-center shadow-glow-accent">
            <FiHome className="w-4 h-4 text-accent-fg" />
          </div>
          <div>
            <h1 className="text-[13px] font-semibold text-nex-bright tracking-tight">Hotel Management</h1>
            <p className="text-[10px] text-nex-muted mt-0.5 uppercase tracking-[0.08em]">
              {isOwner ? 'Owner Panel' : 'Admin Panel'}
            </p>
          </div>
        </div>
        <button onClick={onClose} className="nex-btn-ghost p-1.5" title="Close (Esc)">
          <FiX className="w-4 h-4" />
        </button>
      </header>

      {/* Section label */}
      <div className="px-5 pt-4 pb-2 flex items-center justify-between">
        <h2 className="nex-section-header">Hotels</h2>
        <span className="text-[10px] text-nex-dim font-mono tabular-nums">
          {hotels.length.toString().padStart(2, '0')}
        </span>
      </div>

      {/* Flush list with dividers — no more floating pills */}
      <nav className="flex-1 overflow-y-auto border-y border-nex-border bg-nex-bg/40">
        {hotels.length === 0 && (
          <div className="text-center py-12 px-6">
            <div className="text-[12px] text-nex-muted leading-relaxed">
              No hotels yet.
              <div className="text-nex-dim mt-1 text-[11px]">Use the button below to start.</div>
            </div>
          </div>
        )}
        {hotels.map((h) => {
          const active = h.id === selectedId;
          return (
            <motion.button
              key={h.id}
              onClick={() => onSelect(h.id)}
              whileHover={{ x: 2 }}
              whileTap={{ scale: 0.985 }}
              transition={spring}
              className={[
                'group w-full text-left px-5 py-3 flex items-center gap-3 relative',
                'border-b border-nex-border last:border-b-0',
                'transition-colors duration-150',
                active ? 'bg-gradient-active' : 'hover:bg-nex-hover/50',
              ].join(' ')}
            >
              {active && (
                <span className="absolute left-0 top-0 bottom-0 w-[3px] bg-white shadow-[0_0_10px_rgb(var(--nex-accent-rgb)_/_0.55)]" />
              )}

              {/* ID chip */}
              <span
                className={[
                  'flex-shrink-0 w-7 h-7 rounded-md flex items-center justify-center font-mono text-[11px] tabular-nums font-semibold border',
                  active
                    ? 'bg-white text-accent-fg border-white'
                    : 'bg-nex-elevated text-nex-subtle border-nex-border group-hover:border-nex-border-light',
                ].join(' ')}
              >
                {h.id}
              </span>

              <div className="flex-1 min-w-0">
                <div className={`text-[13px] font-medium truncate ${active ? 'text-nex-bright' : 'text-nex-text'}`}>
                  {h.name}
                </div>
                <div className="text-[10px] text-nex-muted mt-0.5 flex items-center gap-2">
                  <span>{h.rooms.length} room{h.rooms.length === 1 ? '' : 's'}</span>
                  {h.interior_type && (<>
                    <span className="w-0.5 h-0.5 rounded-full bg-nex-dim" />
                    <span className="uppercase tracking-[0.08em] font-semibold">{h.interior_type}</span>
                  </>)}
                </div>
              </div>

              <FiChevronRight
                className={`w-4 h-4 transition-all ${
                  active ? 'text-nex-bright translate-x-0.5' : 'text-nex-dim opacity-0 group-hover:opacity-100'
                }`}
              />
            </motion.button>
          );
        })}
      </nav>

      {!isOwner && (
        <footer className="p-3 space-y-2 bg-nex-bg/40">
          <button onClick={onCreate} className="nex-btn-primary w-full">
            <FiPlus className="w-4 h-4" />
            Create Hotel
          </button>
        </footer>
      )}
    </aside>
  );
}
