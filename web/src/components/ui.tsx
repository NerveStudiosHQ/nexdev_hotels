import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { FiChevronDown, FiCheck } from 'react-icons/fi';
import { useEscapeClose } from '../utils/escape';
import { getUiScale, getUiPosScale, getUiZoom } from '../utils/scale';

// Shared form primitives — exact ports of the nexdev_crafting Card/Row/Toggle/
// Dropdown vocabulary so both resources read as one product.

/** Label + optional hint on the left, control on the right (54px rows). */
export function Row({ label, hint, children, className = '' }: {
  label: React.ReactNode;
  hint?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`min-h-[60px] flex items-center justify-between gap-4 px-4 py-2.5 ${className}`}>
      <div className="flex flex-col min-w-0">
        <span className="text-[15px] font-medium text-[#c1c2c5] leading-snug">{label}</span>
        {hint ? <span className="text-[13px] text-[#909296] leading-snug mt-0.5">{hint}</span> : null}
      </div>
      <div className="flex items-center gap-2 flex-shrink-0">{children}</div>
    </div>
  );
}

// ───────────────────────────────────────────────────────────
// Dropdown — portal-rendered menu so it escapes any transform/
// overflow ancestor. Port of the crafting Dropdown.
// ───────────────────────────────────────────────────────────
export interface DropdownOption {
  value: string;
  label: string;
}

export function Dropdown({ value, options, onChange, placeholder }: {
  value: string;
  options: DropdownOption[];
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const [openUpward, setOpenUpward] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.value === value) ?? null;

  useEscapeClose(open, () => setOpen(false));

  const computePosition = () => {
    if (!triggerRef.current) return;
    // The page is transform-scaled for resolution scaling: getBoundingClientRect
    // and window.innerHeight report visual pixels, while the portal-rendered
    // menu is laid out in scaled CSS pixels — so measure in visual space and
    // divide the final style values by the scale factor.
    const scale = getUiScale();
    const posScale = getUiPosScale();
    // Viewport size converted into the same coordinate space rects are
    // reported in — keeps flip/clamp math exact under every zoom scheme.
    const vwRect = (window.innerWidth * scale) / getUiZoom();
    const vhRect = (window.innerHeight * scale) / getUiZoom();
    const rect = triggerRef.current.getBoundingClientRect();
    const gap = 6 * scale;
    const maxMenuHeight = 256 * scale;
    const spaceBelow = vhRect - rect.bottom - gap;
    const spaceAbove = rect.top - gap;
    const upward = spaceBelow < 160 * scale && spaceAbove > spaceBelow;
    setOpenUpward(upward);

    // The menu is at least as wide as its trigger but grows to fit the longest
    // option, clamped to the space left of the screen edge — labels are never
    // cut off. Offsets divide by the measured position factor, lengths by the
    // measured size factor (they can differ across CEF builds under zoom).
    const style: React.CSSProperties = {
      position: 'fixed',
      left: Math.max(8 * scale, rect.left) / posScale,
      minWidth: rect.width / scale,
      width: 'max-content',
      maxWidth: (vwRect - Math.max(8 * scale, rect.left) - 8 * scale) / scale,
      zIndex: 9999,
    };
    if (upward) {
      style.bottom = (vhRect - rect.top + gap) / posScale;
      style.maxHeight = Math.min(maxMenuHeight, spaceAbove) / scale;
    } else {
      style.top = (rect.bottom + gap) / posScale;
      style.maxHeight = Math.min(maxMenuHeight, spaceBelow) / scale;
    }
    setMenuStyle(style);
  };

  useLayoutEffect(() => {
    if (!open) return;
    computePosition();
    const onScrollOrResize = () => computePosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (
        triggerRef.current && !triggerRef.current.contains(e.target as Node) &&
        menuRef.current && !menuRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  return (
    <div className="relative w-full">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((s) => !s)}
        className="nexdev-input flex justify-between items-center cursor-pointer text-left"
      >
        <span className={`truncate ${selected ? 'text-white' : 'text-nexdev-dim'}`}>
          {selected?.label ?? placeholder ?? 'Select…'}
        </span>
        <FiChevronDown className={`w-4 h-4 text-nexdev-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && (
            <motion.div
              ref={menuRef}
              initial={{ opacity: 0, y: openUpward ? 4 : -4, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: openUpward ? 4 : -4, scale: 0.98 }}
              transition={{ duration: 0.12, ease: [0.16, 1, 0.3, 1] }}
              style={menuStyle}
              className="overflow-y-auto bg-[#25262b] border border-[#373a40] rounded-nexdev shadow-modal"
            >
              {options.map((opt) => (
                <button
                  type="button"
                  key={opt.value}
                  onClick={() => { onChange(opt.value); setOpen(false); }}
                  className={`w-full flex items-center gap-2 px-3.5 py-2.5 text-[15px] font-medium text-left transition-colors ${
                    opt.value === value ? 'bg-[#2c2e33] text-white' : 'text-nexdev-subtle hover:bg-[#2c2e33] hover:text-white'
                  }`}
                >
                  {opt.value === value ? <FiCheck className="w-4 h-4 shrink-0" /> : <span className="w-4 shrink-0" />}
                  <span className="whitespace-nowrap">{opt.label}</span>
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}

/** Switch — accent filled when on, same dimensions as the crafting toggle. */
export function Toggle({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`relative inline-flex items-center shrink-0 w-[46px] h-[26px] rounded-full cursor-pointer transition-colors duration-200 ${
        value ? 'bg-white' : 'bg-[#25262b] border border-[#373a40] hover:bg-[#2c2e33]'
      }`}
    >
      <motion.span
        initial={false}
        animate={{ x: value ? 22 : 2 }}
        transition={{ type: 'spring', stiffness: 600, damping: 32 }}
        className={`absolute w-[20px] h-[20px] rounded-full shadow-[0_1px_3px_rgba(0,0,0,0.4)] ${
          value ? 'bg-black' : 'bg-[#909296]'
        }`}
        style={{ top: 2, left: 0 }}
      />
    </button>
  );
}
