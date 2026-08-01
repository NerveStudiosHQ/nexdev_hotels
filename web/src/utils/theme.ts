// Applies the configured accent color to the CSS variables that the whole
// theme is driven by. Every text-white / bg-white / border-white utility and
// the nex.accent* tokens follow `--nexdev-accent-rgb`; text that sits ON an accent
// fill (primary buttons, badges) uses `--nexdev-accent-fg`, which we set to black
// or white based on the accent's luminance so it's always readable.
//
// Accepts hex ('#e11d48', '#fff') or an "r g b" / "r,g,b" triplet.

function parseColor(color: string): [number, number, number] | null {
  let h = String(color).trim();

  if (h.startsWith('#')) {
    h = h.slice(1);
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    if (h.length === 6) {
      const r = parseInt(h.slice(0, 2), 16);
      const g = parseInt(h.slice(2, 4), 16);
      const b = parseInt(h.slice(4, 6), 16);
      if (![r, g, b].some(Number.isNaN)) return [r, g, b];
    }
    return null;
  }

  const parts = h.split(/[\s,]+/).map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return [parts[0], parts[1], parts[2]] as [number, number, number];
  }
  return null;
}

// Perceived luminance (sRGB → relative luminance, WCAG formula).
function luminance([r, g, b]: [number, number, number]): number {
  const srgb = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
}

export function applyAccent(color?: string | null): void {
  if (!color) return;
  const rgb = parseColor(color);
  if (!rgb) return;

  const root = document.documentElement.style;
  root.setProperty('--nexdev-accent-rgb', rgb.join(' '));
  // Light accent → near-black text; dark accent → near-white text.
  root.setProperty('--nexdev-accent-fg', luminance(rgb) > 0.45 ? '9 9 11' : '250 250 250');
}
