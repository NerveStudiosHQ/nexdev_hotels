import { useEffect, useRef } from 'react';

// Global Escape-key stack. Every open layer (panel, modal, dialog) registers
// itself; pressing Esc closes only the topmost layer, so nested menus unwind
// one step at a time instead of everything closing at once.
const stack: Array<React.MutableRefObject<() => void>> = [];
let bound = false;

function ensureBound() {
  if (bound) return;
  bound = true;
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    const top = stack[stack.length - 1];
    if (top) top.current();
  });
}

export function useEscapeClose(active: boolean, onClose: () => void): void {
  const ref = useRef(onClose);
  ref.current = onClose;
  useEffect(() => {
    if (!active) return;
    ensureBound();
    stack.push(ref);
    return () => {
      const i = stack.indexOf(ref);
      if (i !== -1) stack.splice(i, 1);
    };
  }, [active]);
}
