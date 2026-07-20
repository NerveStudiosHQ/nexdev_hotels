// Resolution-proportional UI scaling. The interface is designed against a
// 1920×1080 baseline; the page is zoomed by min(w/1920, h/1080) so every menu
// keeps the exact same proportions on 720p, 1440p, 4K and ultrawide, with
// text re-rasterized at target size (crisp — unlike transform scaling, which
// GPU-stretches rasterized layers and blurs).
//
// CEF builds disagree on how zoom is REPORTED (some exclude it from
// getBoundingClientRect while still rendering it), so measurements are never
// trusted for physical sizing:
//  · The page is sized by the intended zoom factor — if the content is
//    visually zoomed at all, that mapping is exact by definition.
//  · A hidden probe measures how rects map under zoom, used ONLY for
//    portal-positioned popups — there, self-consistency with the trigger's
//    measured rect is what matters, so the measured factor is always right
//    for that job no matter which reporting scheme the build uses.
//  · If the build ignores zoom entirely (style value doesn't stick), fall
//    back to transform scaling — correct geometry, worst case soft text.
//  · CEF does not reliably fire `resize` when the game changes resolution
//    (and can report a placeholder size at boot), so the viewport is polled
//    and the scale re-applied the moment the real dimensions change.
const BASE_W = 1920;
const BASE_H = 1080;

let intendedZoom = 1; // the zoom factor currently applied
let sizeFactor = 1; // rect px reported per CSS px of width/height
let posFactor = 1;  // rect px reported per CSS px of fixed left/top

export function getUiZoom(): number {
  return intendedZoom;
}
export function getUiScale(): number {
  return sizeFactor;
}
export function getUiPosScale(): number {
  return posFactor;
}

function apply(): void {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (!vw || !vh) return; // placeholder viewport during boot — poll retries

  const scale = Math.max(0.5, Math.min(vw / BASE_W, vh / BASE_H));
  intendedZoom = scale;
  const b = document.body.style as CSSStyleDeclaration & { zoom?: string };
  b.transform = '';
  b.transformOrigin = '';
  b.width = '';
  b.height = '';
  b.zoom = String(scale);

  const zoomSupported = String(b.zoom || '') !== '';

  if (!zoomSupported) {
    // Transform fallback: geometry-safe on every engine.
    b.zoom = '';
    b.transformOrigin = '0 0';
    b.transform = `scale(${scale})`;
    b.width = `${vw / scale}px`;
    b.height = `${vh / scale}px`;
    sizeFactor = scale; // transforms are always included in rects
    posFactor = scale;
    document.documentElement.style.setProperty('--ui-scale', String(scale));
    return;
  }

  // Zoom path. Physical mapping is the intended factor by definition; size the
  // page with it so edge-anchored layouts fill the screen exactly.
  b.width = `${vw / scale}px`;
  b.height = `${vh / scale}px`;
  document.documentElement.style.setProperty('--ui-scale', String(scale));

  // Probe how this build REPORTS zoomed geometry (rect px per CSS px) — used
  // only to convert popup measurements back into style values.
  const probe = document.createElement('div');
  probe.style.cssText = 'position:fixed;left:100px;top:0;width:100px;height:10px;visibility:hidden;pointer-events:none';
  document.body.appendChild(probe);
  const r = probe.getBoundingClientRect();
  sizeFactor = r.width / 100 || 1;
  posFactor = r.left / 100 || 1;
  document.body.removeChild(probe);
}

export function initUiScale(): void {
  let lastW = -1;
  let lastH = -1;
  const tick = () => {
    if (window.innerWidth === lastW && window.innerHeight === lastH) return;
    lastW = window.innerWidth;
    lastH = window.innerHeight;
    apply();
  };
  tick();
  window.addEventListener('resize', tick);
  // Resolution-change watchdog — CEF frequently skips the resize event.
  window.setInterval(tick, 500);
}
