// Resolution-proportional UI scaling. The interface is designed against a
// 1920×1080 baseline; the body is scaled by min(w/1920, h/1080) so every menu
// keeps the exact same proportions on 720p, 1440p, 4K and ultrawide.
//
// Scaling is done with transform: scale() + compensated body size rather than
// CSS zoom — transform coordinate semantics are identical in every Chromium/
// CEF version (zoom's treatment of fixed-position elements is not).
// The factor is mirrored into --ui-scale so CSS can compensate viewport units
// (which resolve pre-transform) where they cap element sizes.
const BASE_W = 1920;
const BASE_H = 1080;

export function getUiScale(): number {
  const v = parseFloat(document.documentElement.style.getPropertyValue('--ui-scale'));
  return Number.isFinite(v) && v > 0 ? v : 1;
}

export function initUiScale(): void {
  const apply = () => {
    const scale = Math.max(0.5, Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H));
    document.documentElement.style.setProperty('--ui-scale', String(scale));
    const b = document.body.style;
    b.transformOrigin = '0 0';
    b.transform = `scale(${scale})`;
    // Viewport units, not % — a % height would need an explicit height on
    // <html> to resolve and silently collapses the page to 0px without one.
    b.width = `${100 / scale}vw`;
    b.height = `${100 / scale}vh`;
  };
  apply();
  window.addEventListener('resize', apply);
}
