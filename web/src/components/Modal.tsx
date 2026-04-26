import { useEffect } from 'react';
import { FiX } from 'react-icons/fi';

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
    <div className="absolute inset-0 z-50 flex items-center justify-center animate-fade-in">
      {/* Solid layered backdrop — no backdrop-filter (CEF doesn't render it) */}
      <div className="absolute inset-0 bg-black/75" onClick={onClose} />
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ background: 'radial-gradient(ellipse 600px 500px at 50% 50%, rgba(255,255,255,0.06), transparent 65%)' }}
      />

      <div
        className="relative bg-gradient-panel rounded-nex-lg shadow-modal animate-scale-in overflow-hidden"
        style={{ width }}
      >
        {/* top accent line */}
        <span className="absolute top-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-nex-accent/55 to-transparent pointer-events-none" />

        <header className="px-5 py-4 border-b border-nex-border flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-[14px] font-semibold text-nex-bright tracking-tight">{title}</h3>
            {subtitle && <p className="text-[11px] text-nex-muted mt-0.5">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="nex-btn-ghost p-1.5"><FiX className="w-4 h-4" /></button>
        </header>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}
