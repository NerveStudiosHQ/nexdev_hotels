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
      transition={{ duration: 0.12, ease: 'easeOut' }}
      style={{ pointerEvents: isTop ? 'auto' : 'none' }}
    >
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
        className="absolute inset-0 bg-black/80"
        onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.1, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 560, damping: 34, mass: 0.7 }}
        className="relative w-[440px] nexdev-glass rounded-nexdev-lg overflow-hidden"
      >
        <header className="px-5 py-3.5 border-b border-nexdev-border bg-nexdev-bg flex items-center gap-2.5">
          <div className={[
            'w-9 h-9 rounded-nexdev border flex items-center justify-center shrink-0',
            danger ? 'bg-nexdev-danger-dim border-[#4a2a2d] text-nexdev-danger' : 'bg-nexdev-card border-nexdev-border-light text-nexdev-bright',
          ].join(' ')}>
            <FiAlertTriangle className="w-4 h-4" />
          </div>
          <h3 className="text-[15px] font-semibold text-nexdev-bright tracking-tight flex-1 truncate">{title}</h3>
          <button onClick={onCancel} className="nexdev-btn-ghost p-1.5">
            <FiX className="w-4 h-4" />
          </button>
        </header>

        <div className="px-5 py-4">
          <p className="text-[14px] text-nexdev-subtle leading-relaxed">{message}</p>
        </div>

        <div className="px-5 py-3.5 border-t border-nexdev-border bg-nexdev-bg flex gap-2">
          <button onClick={onCancel} className="nexdev-btn flex-1">{cancelLabel ?? ui.btn_cancel}</button>
          <button
            onClick={onConfirm}
            className={(danger ? 'nexdev-btn-danger' : 'nexdev-btn-primary') + ' flex-1'}
            autoFocus
          >
            {confirmLabel ?? ui.btn_confirm}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}
