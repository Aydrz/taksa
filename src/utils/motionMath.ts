export function easeOutCubic(progress: number): number {
  const t = Math.max(0, Math.min(1, progress));
  return 1 - Math.pow(1 - t, 3);
}

export function interpolateInteger(from: number, to: number, progress: number): number {
  if (progress <= 0) return Math.round(from);
  if (progress >= 1) return Math.round(to);
  return Math.round(from + (to - from) * easeOutCubic(progress));
}

export type SwipeDirection = 'next' | 'prev' | 'none';

/**
 * Resolves whether a horizontal pointer drag across a card deck
 * should switch to the next card, previous card, or snap back.
 */
export function resolveSwipeDirection(
  deltaX: number,
  elapsedMs: number,
  currentIndex: number,
  totalCount: number,
): SwipeDirection {
  if (totalCount <= 1) return 'none';
  const absX = Math.abs(deltaX);
  const isQuickFlick = absX >= 26 && elapsedMs > 0 && elapsedMs <= 240;
  const passedThreshold = absX >= 52 || isQuickFlick;
  if (!passedThreshold) return 'none';

  if (deltaX < 0 && currentIndex < totalCount - 1) return 'next';
  if (deltaX > 0 && currentIndex > 0) return 'prev';
  return 'none';
}

/**
 * Applies soft rubber-band resistance when dragging past the first or last card.
 */
export function applyEdgeResistance(
  deltaX: number,
  currentIndex: number,
  totalCount: number,
): number {
  const pullingPastStart = currentIndex <= 0 && deltaX > 0;
  const pullingPastEnd = currentIndex >= totalCount - 1 && deltaX < 0;
  if (pullingPastStart || pullingPastEnd) {
    return Math.round(deltaX * 0.28);
  }
  return Math.max(-140, Math.min(140, Math.round(deltaX)));
}
