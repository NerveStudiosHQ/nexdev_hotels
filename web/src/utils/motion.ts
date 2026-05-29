// Shared framer-motion presets so every surface animates with one consistent,
// springy vocabulary (mirrors the crafting panel's motion language).
import type { Variants, Transition } from 'framer-motion';

export const EASE = [0.16, 1, 0.3, 1] as const;

export const spring: Transition = { type: 'spring', stiffness: 420, damping: 32, mass: 0.7 };
export const softSpring: Transition = { type: 'spring', stiffness: 260, damping: 26 };

// Container that staggers its children in. Use initial="hidden" animate="show".
export const staggerContainer = (staggerChildren = 0.04, delayChildren = 0.03): Variants => ({
  hidden: {},
  show: { transition: { staggerChildren, delayChildren } },
});

// A list/grid item that fades + lifts in.
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 12 },
  show: { opacity: 1, y: 0, transition: { duration: 0.34, ease: EASE } },
};

export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.96, y: 8 },
  show: { opacity: 1, scale: 1, y: 0, transition: { duration: 0.3, ease: EASE } },
};
