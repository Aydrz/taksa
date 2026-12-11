/**
 * GPU-composited atmospheric background layer with luminous violet silk aura
 * and fine concentric rings. Uses pure radial-gradient GPU layers (no expensive
 * full-screen CSS blur filters) and freezes under prefers-reduced-motion: reduce.
 */
export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
    >
      {/* Subtle top-zenith violet silk aura */}
      <div className="taksa-ambient-orb-a" />

      {/* Subtle lower-right horizon violet glow */}
      <div className="taksa-ambient-orb-b" />

      {/* Whisper-fine concentric architectural rings (Behance Design Foundation motif) */}
      <svg
        viewBox="0 0 800 800"
        className="taksa-ambient-rings"
        focusable="false"
      >
        <circle cx="400" cy="400" r="170" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="400" cy="400" r="265" fill="none" stroke="currentColor" strokeWidth="1" />
        <circle cx="400" cy="400" r="360" fill="none" stroke="currentColor" strokeWidth="1" strokeDasharray="3 8" />
      </svg>
    </div>
  );
}
