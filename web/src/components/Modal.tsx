import { useEffect } from 'react';
import { FiX } from 'react-icons/fi';
import { motion } from 'framer-motion';

interface Props {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}

export function Modal({ title, subtitle, onClose, children, width = 480 }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="absolute inset-0 z-50 flex items-center justify-center">
      {/* Solid layered backdrop — no backdrop-filter (CEF doesn't render it) */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.18, ease: 'easeOut' }}
        className="absolute inset-0 bg-black/75"
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 600px 500px at 50% 50%, rgb(var(--nex-accent-rgb) / 0.07), transparent 65%)' }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.14, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
        className="relative nex-panel-sheen bg-gradient-panel rounded-nex-lg shadow-modal overflow-hidden"
        style={{ width }}
      >
        <header className="px-5 py-4 border-b border-nex-border flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-nex-bright tracking-tight">{title}</h3>
            {subtitle && <p className="text-[11px] text-nex-muted mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>
        <div className="p-5">{children}</div>
      </motion.div>
    </div>
  );
}
