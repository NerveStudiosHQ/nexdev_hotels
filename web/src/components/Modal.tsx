import { FiX } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { useEscapeClose } from '../utils/escape';
import { useModalLayer } from '../utils/layers';

interface Props {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  width?: number;
}

export function Modal({ title, subtitle, onClose, children, width = 480 }: Props) {
  useEscapeClose(true, onClose);
  // Only the topmost dialog stays visible — anything stacked beneath fades
  // out entirely and returns when the layer above closes.
  const { isTop } = useModalLayer(true);

  return (
    <motion.div
      className="absolute inset-0 z-50 flex items-center justify-center"
      initial={false}
      animate={{ opacity: isTop ? 1 : 0 }}
      transition={{ duration: 0.12, ease: 'easeOut' }}
      style={{ pointerEvents: isTop ? 'auto' : 'none' }}
    >
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.12, ease: 'easeOut' }}
        className="absolute inset-0 bg-black/75"
        onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.1, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 560, damping: 34, mass: 0.7 }}
        className="relative nexdev-glass rounded-nexdev-lg overflow-hidden max-h-[calc(90vh/var(--ui-scale))] flex flex-col"
        style={{ width }}
      >
        <header className="px-5 py-4 border-b border-nexdev-border bg-nexdev-bg flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[19px] font-bold text-white leading-tight truncate">{title}</h3>
            {subtitle && <p className="text-[13px] text-nexdev-muted mt-1 font-medium">{subtitle}</p>}
          </div>
          <button
            onClick={onClose}
            className="w-11 h-11 rounded-nexdev border border-nexdev-border-light bg-nexdev-card hover:bg-nexdev-hover hover:border-nexdev-border-bright flex items-center justify-center text-nexdev-subtle hover:text-white transition-colors shrink-0"
          >
            <FiX className="w-4 h-4" />
          </button>
        </header>
        <div className="p-5 overflow-y-auto scrollbar-hide">{children}</div>
      </motion.div>
    </motion.div>
  );
}
