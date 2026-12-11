import { describe, expect, it } from 'vitest';
import {
  applyEdgeResistance,
  easeOutCubic,
  interpolateInteger,
  resolveSwipeDirection,
} from '../../src/utils/motionMath';

describe('motionMath (rolling numbers and swipe gestures)', () => {
  it('interpolates integers smoothly with ease-out deceleration', () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);

    expect(interpolateInteger(1_000_000, 2_500_000, 0)).toBe(1_000_000);
    expect(interpolateInteger(1_000_000, 2_500_000, 1)).toBe(2_500_000);
    const mid = interpolateInteger(1_000_000, 2_500_000, 0.5);
    expect(mid).toBeGreaterThan(1_750_000);
    expect(mid).toBeLessThan(2_500_000);
  });

  it('resolves horizontal swipe threshold and quick flick velocity within deck bounds', () => {
    expect(resolveSwipeDirection(-60, 320, 0, 3)).toBe('next');
    expect(resolveSwipeDirection(60, 320, 1, 3)).toBe('prev');
    expect(resolveSwipeDirection(-30, 140, 0, 3)).toBe('next');
    expect(resolveSwipeDirection(-20, 400, 0, 3)).toBe('none');
    expect(resolveSwipeDirection(80, 200, 0, 3)).toBe('none');
    expect(resolveSwipeDirection(-80, 200, 2, 3)).toBe('none');
    expect(resolveSwipeDirection(-80, 200, 0, 1)).toBe('none');
  });

  it('applies soft rubber-band resistance at deck edges and clamps mid-deck travel', () => {
    expect(applyEdgeResistance(100, 0, 3)).toBe(28);
    expect(applyEdgeResistance(-100, 2, 3)).toBe(-28);
    expect(applyEdgeResistance(-80, 0, 3)).toBe(-80);
    expect(applyEdgeResistance(-260, 1, 3)).toBe(-140);
  });
});
