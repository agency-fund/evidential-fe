import { describe, expect, it } from 'vitest';
import {
  FOREST_X_TICK_COUNT,
  computeFrequentistForestXAxis,
  evenAxisTicks,
  orderBySpecArmIds,
} from './forest-plot-utils';

describe('evenAxisTicks', () => {
  it('includes both ends and the requested count', () => {
    expect(evenAxisTicks(0, 4, 5)).toEqual([0, 1, 2, 3, 4]);
  });
});

describe('computeFrequentistForestXAxis', () => {
  it('puts 0 at the leftmost tick when every value is on the positive side', () => {
    const { minX, maxX, ticks } = computeFrequentistForestXAxis([0, 0.55, 0.1, 1.0]);
    expect(ticks).toHaveLength(FOREST_X_TICK_COUNT);
    expect(ticks[0]).toBe(0);
    expect(minX).toBeLessThan(0);
    expect(maxX).toBeGreaterThan(ticks[ticks.length - 1]);
    expect(ticks[ticks.length - 1]).toBeGreaterThanOrEqual(1.0);
  });

  it('puts 0 at the rightmost tick when every value is on the negative side', () => {
    const { minX, maxX, ticks } = computeFrequentistForestXAxis([-1.0, -0.4, 0]);
    expect(ticks[ticks.length - 1]).toBe(0);
    expect(maxX).toBeGreaterThan(0);
    expect(minX).toBeLessThan(ticks[0]);
    expect(ticks[0]).toBeLessThanOrEqual(-1.0);
  });

  it('puts 0 on a middle tick when values fall on both sides', () => {
    const { minX, maxX, ticks } = computeFrequentistForestXAxis([-1, 0, 1]);
    expect(minX).toBeLessThan(0);
    expect(maxX).toBeGreaterThan(0);
    expect(ticks).toContain(0);
    expect(ticks.indexOf(0)).toBeGreaterThan(0);
    expect(ticks.indexOf(0)).toBeLessThan(ticks.length - 1);
  });

  it('places 0 toward the left when the positive side is larger', () => {
    const { ticks } = computeFrequentistForestXAxis([-1, 0, 3]);
    expect(ticks.indexOf(0)).toBe(1);
  });

  it('places 0 toward the right when the negative side is larger', () => {
    const { ticks } = computeFrequentistForestXAxis([-3, 0, 1]);
    expect(ticks.indexOf(0)).toBe(3);
  });

  it('keeps five even ticks with 0 on the lattice', () => {
    const { minX, maxX, ticks } = computeFrequentistForestXAxis([-1.2, 0, 0.8]);
    expect(ticks).toHaveLength(FOREST_X_TICK_COUNT);
    const step = ticks[1] - ticks[0];
    ticks.forEach((tick, i) => {
      expect(tick).toBeCloseTo(ticks[0] + i * step);
    });
    expect(ticks).toContain(0);
    expect(minX).toBeLessThan(ticks[0]);
    expect(maxX).toBeGreaterThan(ticks[ticks.length - 1]);
  });

  it('ignores a historical hint on the other side of 0 so a one-sided plot stays one-sided', () => {
    const { ticks } = computeFrequentistForestXAxis([0, 1], -2, 1);
    expect(ticks[0]).toBe(0);
  });

  it('uses a same-side historical hint to widen the domain', () => {
    const { maxX } = computeFrequentistForestXAxis([0, 1], undefined, 5);
    expect(maxX).toBeGreaterThanOrEqual(5);
  });
});

describe('orderBySpecArmIds', () => {
  it('sorts items into design-spec arm order', () => {
    const items = [{ armId: 'a' }, { armId: 'b' }, { armId: 'c' }];
    expect(orderBySpecArmIds(items, ['c', 'a', 'b'], (item) => item.armId).map((item) => item.armId)).toEqual([
      'c',
      'a',
      'b',
    ]);
  });

  it('keeps unknown arm ids after spec arms, in original order', () => {
    const items = [{ armId: 'extra-2' }, { armId: 'b' }, { armId: 'extra-1' }, { armId: 'a' }];
    expect(orderBySpecArmIds(items, ['a', 'b'], (item) => item.armId).map((item) => item.armId)).toEqual([
      'a',
      'b',
      'extra-2',
      'extra-1',
    ]);
  });

  it('preserves original order when the spec list is empty', () => {
    const items = [{ armId: 'b' }, { armId: 'a' }];
    expect(orderBySpecArmIds(items, [], (item) => item.armId)).toEqual(items);
  });
});
