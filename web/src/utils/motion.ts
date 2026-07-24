// Shared framer-motion presets + hooks so every surface animates with one
// consistent, springy vocabulary.
import { useEffect, useRef, useState } from 'react';
import { useMotionValue, useSpring } from 'framer-motion';
import type { Variants, Transition } from 'framer-motion';

export const EASE = [0.16, 1, 0.3, 1] as const;

export const spring: Transition = { type: 'spring', stiffness: 560, damping: 34, mass: 0.7 };
export const softSpring: Transition = { type: 'spring', stiffness: 380, damping: 30 };
export const snappy: Transition = { type: 'spring', stiffness: 700, damping: 32 };

// Container that staggers its children in. Use initial="hidden" animate="show".
export const staggerContainer = (staggerChildren = 0.02, delayChildren = 0): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren, delayChildren } },
});

export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: { opacity: 1, y: 0, transition: { duration: 0.18, ease: EASE } },
};

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  show: { opacity: 1, transition: { duration: 0.15, ease: EASE } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.97, y: 6 },
  show: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.16, ease: EASE } },
};

// Directional slide for tab/page transitions. Pass the direction via the
// `custom` prop on both AnimatePresence and the motion child so enter+exit
// always resolve against the current direction (AnimatePresence mode="wait").
// Opacity + transform only — animated blur() forces full-layer repaints in CEF.
export const slideVariants: Variants = {
  hidden: (dir: number) => ({ opacity: 0, x: 16 * dir }),
  show: { opacity: 1, x: 0, transition: { duration: 0.16, ease: EASE } },
  exit: (dir: number) => ({ opacity: 0, x: -16 * dir, transition: { duration: 0.1, ease: 'easeIn' } }),
};

// Smoothly counts a number up from its previous value (easeOutCubic).
export function useCountUp(target = 0, duration = 350): number {
  const numeric = typeof target === 'number' ? target : Number(target);
  const isNum = !Number.isNaN(numeric);
  const [value, setValue] = useState(isNum ? numeric : 0);
  const fromRef = useRef(isNum ? numeric : 0);

  useEffect(() => {
    if (!isNum) return;
    const from = fromRef.current;
    const to = numeric;
    if (from === to) { setValue(to); return; }

    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(from + (to - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [numeric, isNum, duration]);

  return isNum ? value : (target as unknown as number);
}

// Pointer-driven 3D tilt. Spread the returned handlers on a motion element and
// apply `style` (rotateX/rotateY + perspective). `max` = max tilt in degrees.
export function useTilt(max = 8) {
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const rotateX = useSpring(rx, { stiffness: 300, damping: 22 });
  const rotateY = useSpring(ry, { stiffness: 300, damping: 22 });

  const onMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    ry.set(px * max * 2);
    rx.set(-py * max * 2);
  };
  const onMouseLeave = () => { rx.set(0); ry.set(0); };

  return {
    handlers: { onMouseMove, onMouseLeave },
    style: { rotateX, rotateY, transformPerspective: 900 } as const,
  };
}
