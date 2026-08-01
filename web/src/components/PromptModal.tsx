import { useState } from 'react';
import { FiX } from 'react-icons/fi';
import { motion } from 'framer-motion';
import { useLocales } from '../providers/LocaleProvider';
import { useEscapeClose } from '../utils/escape';
import { useModalLayer } from '../utils/layers';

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
  useEscapeClose(true, onCancel);
  const { isTop } = useModalLayer(true);

  const submit = () => {
    const v = value.trim();
    if (!v) return;
    void onConfirm(v);
  };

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
        className="absolute inset-0 bg-black/75"
        onMouseDown={(e) => e.target === e.currentTarget && onCancel()}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.97, y: 6, transition: { duration: 0.1, ease: 'easeIn' } }}
        transition={{ type: 'spring', stiffness: 560, damping: 34, mass: 0.7 }}
        className="relative w-[420px] nexdev-glass rounded-nexdev-lg overflow-hidden"
      >
        <header className="px-5 py-3.5 border-b border-nexdev-border bg-nexdev-bg flex items-center justify-between">
          <h3 className="text-[16px] font-semibold text-white tracking-tight">{title}</h3>
          <button onClick={onCancel} className="nexdev-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>

        <div className="px-5 py-4">
          {label && <label className="nexdev-label">{label}</label>}
          <input
            autoFocus value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit()}
            placeholder={placeholder}
            className="nexdev-input"
          />
        </div>

        <div className="px-5 py-3.5 border-t border-nexdev-border bg-nexdev-bg flex gap-2 justify-end">
          <button onClick={onCancel} className="nexdev-btn">{ui.btn_cancel}</button>
          <button onClick={submit} disabled={!value.trim()} className="nexdev-btn-primary">{confirmLabel ?? ui.btn_ok}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
