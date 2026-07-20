import { useEffect } from 'react';
import { FiAlertTriangle, FiX } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { useLocales } from '../providers/LocaleProvider';
import { useEscapeClose } from '../utils/escape';
import { useModalLayer } from '../utils/layers';

interface Props {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmModal({
  title, message,
  confirmLabel, cancelLabel,
  danger, onConfirm, onCancel,
}: Props) {
  const { ui } = useLocales();
  useEscapeClose(true, onCancel);
  const { isTop } = useModalLayer(true);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter') void onConfirm();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onConfirm]);

  return (
    <motion.div
      className="absolute inset-0 z-[60] flex items-center justify-center"
      initial={false}
      animate={{ opacity: isTop ? 1 : 0 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      style={{ pointerEvents: isTop ? 'auto' : 'none' }}
    >
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-black/80"
        onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.14, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
        className="relative w-[440px] nex-glass rounded-nex-lg overflow-hidden"
      >
        <header className="px-5 py-3.5 border-b border-nex-border bg-nex-bg flex items-center gap-2.5">
          <div className={[
            'w-8 h-8 rounded-nex border flex items-center justify-center shrink-0',
            danger ? 'bg-nex-danger-dim border-[#4a2a2d] text-nex-danger' : 'bg-nex-card border-nex-border-light text-nex-bright',
          ].join(' ')}>
            <FiAlertTriangle className="w-4 h-4" />
          </div>
          <h3 className="text-[14px] font-semibold text-nex-bright tracking-tight flex-1 truncate">{title}</h3>
          <button onClick={onCancel} className="nex-btn-ghost p-1.5">
            <FiX className="w-4 h-4" />
          </button>
        </header>

        <div className="px-5 py-4">
          <p className="text-[13px] text-nex-subtle leading-relaxed">{message}</p>
        </div>

        <div className="px-5 py-3.5 border-t border-nex-border bg-nex-bg flex gap-2">
          <button onClick={onCancel} className="nex-btn flex-1">{cancelLabel ?? ui.btn_cancel}</button>
          <button
            onClick={onConfirm}
            className={(danger ? 'nex-btn-danger' : 'nex-btn-primary') + ' flex-1'}
            autoFocus
          >
            {confirmLabel ?? ui.btn_confirm}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
