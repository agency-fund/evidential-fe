import { describe, expect, it, vi } from 'vitest';
import { mutate } from 'swr';
import { FieldSummary } from '@/api/methods.schemas';
import {
  FieldSummarySource,
  formatExtentValue,
  getSuggestedValues,
  refreshFieldSummaries,
} from '@/components/features/experiments/querybuilder/field-summary';

vi.mock('swr', () => ({ default: vi.fn(), mutate: vi.fn() }));

const exemplars: FieldSummary = {
  type: 'exemplars',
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
    expect(getSuggestedValues({ type: 'none', reason: 'high_cardinality' }, [])).toEqual([]);
    expect(getSuggestedValues({ type: 'extent', min: 1, max: 2, null_count: 0 }, [])).toEqual([]);
  });
});

describe('refreshFieldSummaries', () => {
  it('refreshes each field once, and keeps the summaries of fields that fail', async () => {
    const fetchSummary = vi.fn<FieldSummarySource['fetchSummary']>(async (fieldName) => {
      if (fieldName === 'broken') throw new Error('warehouse unavailable');
      return { summary: exemplars };
    });
    const source: FieldSummarySource = { getKey: (fieldName) => ['key', fieldName], fetchSummary };

    expect(await refreshFieldSummaries(source, ['country', 'broken', 'country'])).toBe(false);
    expect(fetchSummary.mock.calls).toEqual([
      ['country', { refresh: true }],
      ['broken', { refresh: true }],
    ]);
    expect(vi.mocked(mutate).mock.calls).toEqual([[['key', 'country'], { summary: exemplars }, { revalidate: false }]]);

    expect(await refreshFieldSummaries(source, ['country'])).toBe(true);
  });
});

describe('formatExtentValue', () => {
  it('formats numbers', () => {
    expect(formatExtentValue(3)).toBe('3');
  });

  it('does not round small numbers to zero or shorten large ones', () => {
    expect(formatExtentValue(0.00034)).toBe((0.00034).toLocaleString(undefined, { maximumFractionDigits: 5 }));
    expect(formatExtentValue(1234567.891)).toBe((1234567.891).toLocaleString());
  });

  it('keeps bigint strings unchanged', () => {
    expect(formatExtentValue('9007199254740993')).toBe('9007199254740993');
  });

  it('shows dates and timestamps as dates', () => {
    expect(formatExtentValue('2024-01-31')).toBe('2024-01-31');
    expect(formatExtentValue('2024-01-31T12:34:56')).toBe('2024-01-31');
  });
});
