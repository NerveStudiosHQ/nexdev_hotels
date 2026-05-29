// Backdrop behind the menus. Intentionally CLEAR — the game world shows
// through; we only lay down a soft vignette to darken the screen edges and
// draw focus toward the centered panel.
export function Aurora() {
  return (
    <div
      className="absolute inset-0 pointer-events-none"
      style={{ background: 'radial-gradient(ellipse 78% 78% at 50% 46%, transparent 38%, rgba(0,0,0,0.42) 78%, rgba(0,0,0,0.62) 100%)' }}
    />
  );
}
