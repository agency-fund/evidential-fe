import { describe, expect, it } from 'vitest';
import { orderBySpecArmIds } from './forest-plot-utils';

describe('orderBySpecArmIds', () => {
  it('sorts items into design-spec arm order', () => {
    const items = [{ armId: 'c' }, { armId: 'a' }, { armId: 'b' }];
    expect(orderBySpecArmIds(items, ['a', 'b', 'c'], (item) => item.armId)?.map((item) => item.armId)).toEqual([
      'a',
      'b',
      'c',
    ]);
  });

  it('keeps unknown arm ids after spec arms, in original order', () => {
    const items = [{ armId: 'extra-2' }, { armId: 'b' }, { armId: 'extra-1' }, { armId: 'a' }];
    expect(orderBySpecArmIds(items, ['a', 'b'], (item) => item.armId)?.map((item) => item.armId)).toEqual([
      'a',
      'b',
      'extra-2',
      'extra-1',
    ]);
  });

  it('returns the original array when the spec list is empty', () => {
    const items = [{ armId: 'b' }, { armId: 'a' }];
    expect(orderBySpecArmIds(items, [], (item) => item.armId)).toBe(items);
  });

  it('returns undefined when items is undefined', () => {
    expect(orderBySpecArmIds(undefined, ['a'], (item: { armId: string }) => item.armId)).toBeUndefined();
  });
});
