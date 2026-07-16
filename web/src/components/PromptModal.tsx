import { useEffect, useState } from 'react';
import { FiX } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { useLocales } from '../providers/LocaleProvider';

interface Props {
  title: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmLabel?: string;
  onCancel: () => void;
  onConfirm: (value: string) => void | Promise<void>;
}

// Drop-in replacement for `prompt()`, which doesn't render in CEF and freezes
// the NUI when called.
export function PromptModal({
  title, label, defaultValue = '', placeholder,
  confirmLabel, onCancel, onConfirm,
}: Props) {
  const { ui } = useLocales();
  const [value, setValue] = useState(defaultValue);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onCancel]);

  const submit = () => {
    const v = value.trim();
    if (!v) return;
    void onConfirm(v);
  };

  return (
    <div className="absolute inset-0 z-[60] flex items-center justify-center">
      <motion.div
        initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
        className="absolute inset-0 bg-black/75"
        onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.14, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 420, damping: 32, mass: 0.7 }}
        className="relative w-[420px] bg-gradient-panel rounded-nex-lg shadow-modal overflow-hidden"
      >
        <span className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-nex-accent/55 to-transparent pointer-events-none" />

        <header className="px-5 py-3 border-b border-nex-border flex items-center justify-between">
          <h3 className="text-[14px] font-semibold text-nex-bright tracking-tight">{title}</h3>
          <button onClick={onCancel} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>

        <div className="p-5">
          {label && <label className="nex-label">{label}</label>}
          <input
            autoFocus value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={placeholder}
            className="nex-input"
          />
          <div className="mt-4 flex gap-2 justify-end">
            <button onClick={onCancel} className="nex-btn">{ui.btn_cancel}</button>
            <button onClick={submit} disabled={!value.trim()} className="nex-btn-primary">{confirmLabel ?? ui.btn_ok}</button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
