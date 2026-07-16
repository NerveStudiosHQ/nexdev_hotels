import { useEffect } from 'react';
import { FiAlertTriangle, FiX } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { useLocales } from '../providers/LocaleProvider';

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
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
      if (e.key === 'Enter')  void onConfirm();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel, onConfirm]);

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-black/80"
        onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background: danger
            ? 'radial-gradient(ellipse 500px 400px at 50% 50%, rgba(248,113,113,0.16), transparent 65%)'
            : 'radial-gradient(ellipse 500px 400px at 50% 50%, rgb(var(--nex-accent-rgb) / 0.08), transparent 65%)',
        }}
      />

      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.14, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
        className="relative w-[440px] bg-gradient-panel rounded-nex-lg overflow-hidden"
        style={{
          boxShadow: danger
            ? '0 30px 60px -12px rgba(0,0,0,0.85), 0 0 0 1px rgba(248,113,113,0.30), 0 0 40px -8px rgba(248,113,113,0.40), inset 0 1px 0 rgba(255,255,255,0.05)'
            : '0 30px 60px -12px rgba(0,0,0,0.85), 0 0 0 1px rgb(var(--nex-accent-rgb) / 0.18), 0 0 40px -8px rgb(var(--nex-accent-rgb) / 0.18), inset 0 1px 0 rgba(255,255,255,0.05)',
        }}
      >
        <span className={`absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent ${danger ? 'via-nex-danger' : 'via-nex-accent'} to-transparent pointer-events-none`} />

        <button onClick={onCancel} className="absolute top-3 right-3 nex-btn-ghost p-1.5">
          <FiX className="w-4 h-4" />
        </button>

        <div className="px-6 pt-7 pb-5 text-center">
          <div
            className={[
              'mx-auto w-12 h-12 rounded-full flex items-center justify-center mb-4',
              danger ? 'bg-nex-danger-dim text-nex-danger' : 'bg-nex-accent-dim text-nex-accent-soft',
            ].join(' ')}
            style={{
              boxShadow: danger
                ? '0 0 24px -2px rgba(248,113,113,0.45), inset 0 0 0 1px rgba(248,113,113,0.30)'
                : '0 0 24px -2px rgb(var(--nex-accent-rgb) / 0.30), inset 0 0 0 1px rgb(var(--nex-accent-rgb) / 0.20)',
            }}
          >
            <FiAlertTriangle className="w-5 h-5" />
          </div>

          <h3 className="text-[15px] font-semibold text-nex-bright tracking-tight">{title}</h3>
          <p className="text-[12px] text-nex-subtle mt-2 leading-relaxed">{message}</p>
        </div>

        <div className="px-5 pb-5 flex gap-2">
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
    </div>
  );
}
