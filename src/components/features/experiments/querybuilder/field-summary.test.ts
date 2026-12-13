import { describe, expect, it } from 'vitest';
import { FieldSummary } from '@/api/methods.schemas';
import { formatExtentValue, getSuggestedValues } from '@/components/features/experiments/querybuilder/field-summary';

const exemplars: FieldSummary = {
  kind: 'exemplars',
  values: [
    { value: 'US', count: 30 },
    { value: 'IN', count: 20 },
    { value: 'KE', count: 10 },
  ],
  truncated: false,
  approx_distinct: 3,
};

describe('getSuggestedValues', () => {
  it('returns exemplars in order', () => {
    expect(getSuggestedValues(exemplars, []).map((v) => v.value)).toEqual(['US', 'IN', 'KE']);
  });

  it('excludes values already chosen', () => {
    expect(getSuggestedValues(exemplars, ['IN']).map((v) => v.value)).toEqual(['US', 'KE']);
  });

  it('returns nothing without exemplars', () => {
    expect(getSuggestedValues(undefined, [])).toEqual([]);
    expect(getSuggestedValues({ kind: 'none', reason: 'high_cardinality' }, [])).toEqual([]);
    expect(getSuggestedValues({ kind: 'extent', min: 1, max: 2, null_count: 0 }, [])).toEqual([]);
  });
});

describe('formatExtentValue', () => {
  it('formats numbers', () => {
    expect(formatExtentValue(3)).toBe('3');
  });

  it('keeps bigint strings unchanged', () => {
    expect(formatExtentValue('9007199254740993')).toBe('9007199254740993');
  });

  it('shows dates and timestamps as dates', () => {
    expect(formatExtentValue('2024-01-31')).toBe('2024-01-31');
    expect(formatExtentValue('2024-01-31T12:34:56')).toBe('2024-01-31');
  });
});
