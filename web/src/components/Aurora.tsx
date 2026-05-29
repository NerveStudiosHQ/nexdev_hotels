// Living backdrop: a near-opaque base with slowly drifting accent "aurora"
// blobs, a faint masked grid, and a vignette. Pure CSS animation so it stays
// alive with no JS cost. Used behind the admin panel and the rent screen.
export function Aurora() {
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      <div className="absolute inset-0" style={{ background: 'radial-gradient(ellipse 120% 100% at 50% 0%, #0c0c12 0%, #060608 60%, #050506 100%)' }} />

      <div className="nex-aurora-blob nex-aurora-1" style={{ width: 560, height: 560, left: '6%',  top: '2%',     background: 'rgb(var(--nex-accent-rgb) / 0.17)' }} />
      <div className="nex-aurora-blob nex-aurora-2" style={{ width: 480, height: 480, right: '4%', top: '14%',    background: 'rgb(var(--nex-accent-rgb) / 0.11)' }} />
      <div className="nex-aurora-blob nex-aurora-3" style={{ width: 640, height: 640, left: '28%', bottom: '-16%', background: 'rgb(var(--nex-accent-rgb) / 0.08)' }} />

      {/* faint grid, faded out toward the edges */}
      <div
        className="absolute inset-0 opacity-[0.05]"
        style={{
          backgroundImage:
            'linear-gradient(rgba(255,255,255,0.6) 1px, transparent 1px),' +
            'linear-gradient(90deg, rgba(255,255,255,0.6) 1px, transparent 1px)',
          backgroundSize: '48px 48px',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black, transparent 72%)',
          maskImage: 'radial-gradient(ellipse at center, black, transparent 72%)',
        }}
      />

      {/* vignette */}
      <div
        className="absolute inset-0"
        style={{ background: 'radial-gradient(ellipse 95% 85% at 50% 42%, transparent 42%, rgba(0,0,0,0.62) 100%)' }}
      />
    </div>
  );
}
