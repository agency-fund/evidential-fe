'use client';

import { createContext, useContext } from 'react';
import useSWR, { Key } from 'swr';
import { FieldSummary, FieldValueCount, InspectFieldResponse } from '@/api/methods.schemas';

/**
 * Describes how to fetch the summary of a field. Supplied by the page that knows the data source and table, so the
 * query builder stays independent of the API.
 */
export interface FieldSummarySource {
  getKey: (fieldName: string) => Key;
  fetchSummary: (fieldName: string) => Promise<InspectFieldResponse>;
}

/** When no source is provided, filters render without suggestions. */
export const FieldSummaryContext = createContext<FieldSummarySource | null>(null);

/**
 * Fetches the summary of a field to guide filter inputs. Summaries are suggestions only; they must never restrict
 * what the user can enter. Errors are ignored, leaving the inputs without suggestions.
 */
export function useFieldSummary(fieldName: string | undefined): FieldSummary | undefined {
  const source = useContext(FieldSummaryContext);
  const key = source && fieldName ? source.getKey(fieldName) : null;
  // Each fetch can query the data warehouse, and the backend does not store string values, so a summary is fetched
  // once per field and reused for the rest of the session.
  const { data } = useSWR(key, () => (source && fieldName ? source.fetchSummary(fieldName) : undefined), {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
  return data?.summary;
}

/**
 * Returns the suggested values for a value input, excluding values already chosen in other inputs of the same filter.
 */
export function getSuggestedValues(
  summary: FieldSummary | undefined,
  excludeValues: ReadonlyArray<string>,
): FieldValueCount[] {
  if (summary?.kind !== 'exemplars') return [];
  const excluded = new Set(excludeValues);
  return summary.values.filter((v) => !excluded.has(v.value));
}

/** Formats an extent bound for display; timestamps are shown as their date to match the date inputs. */
export function formatExtentValue(value: number | string): string {
  if (typeof value === 'number') return value.toLocaleString();
  const isoTimestamp = /^(\d{4}-\d{2}-\d{2})T/.exec(value);
  return isoTimestamp ? isoTimestamp[1] : value;
}
