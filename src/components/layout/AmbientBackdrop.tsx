/**
 * Quiet architectural backdrop without looping blobs or spinning patterns.
 * Provides a single still top vignette so foreground cards retain clear surface separation.
 */
export function AmbientBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="no-print pointer-events-none select-none fixed inset-0 z-0 overflow-hidden"
    >
      <div className="taksa-ambient-plane" />
    </div>
  );
}
