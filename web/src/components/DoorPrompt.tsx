// World-anchored keycap-style E prompt for renter doors.
// Lua side projects the door's world coords to normalized 0..1 screen coords
// and sends them every frame; this component just renders an absolutely-
// positioned keycap with "E" inside, color-coded by lock state.

import { useLocales } from '../providers/LocaleProvider';

interface Props {
  x: number;        // 0..1 screen x
  y: number;        // 0..1 screen y
  locked: boolean;  // red bg if locked, green if unlocked
  scale: number;    // size multiplier from Lua (distance-based)
}

export function DoorPrompt({ x, y, locked, scale }: Props) {
  const { ui } = useLocales();
  const size = Math.round(56 * scale);
  const fontSize = Math.round(28 * scale);

  // Tailwind class strings can't be dynamically computed, so keycap colors
  // are inlined.
  const baseColor = locked ? '#dc2626' : '#16a34a';   // red-600 / green-600
  const topEdge   = locked ? '#fca5a5' : '#86efac';   // red-300 / green-300 (highlight)
  const bottomEdge = locked ? '#7f1d1d' : '#14532d';  // red-900 / green-900 (depressed shadow)
  const glow      = locked ? 'rgba(220, 38, 38, 0.55)' : 'rgba(22, 163, 74, 0.55)';

  return (
    <div
      className="fixed pointer-events-none z-[90] select-none"
      style={{
        left: `${x * 100}%`,
        top:  `${y * 100}%`,
        transform: 'translate(-50%, -50%)',
      }}
    >
      <div
        className="flex items-center justify-center font-bold"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          fontSize: `${fontSize}px`,
          // Literal white — the keycap is red/green, so the glyph must stay
          // white for legibility regardless of the configured accent.
          color: '#ffffff',
          fontFamily: 'Inter, system-ui, sans-serif',
          backgroundColor: baseColor,
          borderRadius: `${Math.round(10 * scale)}px`,
          // Multi-layered shadow gives a physical keycap feel — outer glow,
          // pressed-in bottom edge, light top edge highlight, drop shadow.
          boxShadow: [
            `0 0 ${Math.round(18 * scale)}px ${glow}`,                                            // ambient glow
            `inset 0 ${Math.round(2 * scale)}px 0 ${topEdge}`,                                    // top highlight
            `inset 0 -${Math.round(4 * scale)}px 0 ${bottomEdge}`,                                // bottom shadow (depressed)
            `inset 0 0 0 ${Math.max(1, Math.round(2 * scale))}px rgba(0,0,0,0.35)`,               // dark border
            `0 ${Math.round(4 * scale)}px ${Math.round(8 * scale)}px rgba(0,0,0,0.55)`,           // ground shadow
          ].join(', '),
          textShadow: '0 1px 2px rgba(0,0,0,0.7)',
          letterSpacing: '0.02em',
          paddingBottom: `${Math.round(2 * scale)}px`,  // visual centering compensating for bottom shadow
          transition: 'background-color 120ms ease-out, box-shadow 120ms ease-out',
        }}
      >
        {ui.key_e}
      </div>
    </div>
  );
}
