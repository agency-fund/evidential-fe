'use client';

import { createContext, useContext } from 'react';
import useSWR, { Key, mutate } from 'swr';
import {
  FieldSummary,
  FieldValueCount,
  InspectFieldInDatasourceParams,
  InspectFieldResponse,
} from '@/api/methods.schemas';

/**
 * Describes how to fetch the summary of a field. Supplied by the page that knows the data source and table, so the
 * query builder stays independent of the API.
 */
export interface FieldSummarySource {
  getKey: (fieldName: string) => Key;
  fetchSummary: (fieldName: string, params?: InspectFieldInDatasourceParams) => Promise<InspectFieldResponse>;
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
  // The backend stores summaries, but a fetch can still query the data warehouse when none is stored or it expired, so a
  // summary is fetched once per field and reused for the rest of the session, unless refreshFieldSummaries replaces it.
  const { data } = useSWR(key, () => (source && fieldName ? source.fetchSummary(fieldName) : undefined), {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
  return data?.summary;
}

/**
 * Recomputes the summaries of the named fields and shows them in place of the current ones. A field whose request fails
 * keeps its current summary. Returns whether every request succeeded.
 */
export async function refreshFieldSummaries(
  source: FieldSummarySource,
  fieldNames: ReadonlyArray<string>,
): Promise<boolean> {
  const results = await Promise.allSettled(
    [...new Set(fieldNames)].map(async (fieldName) => {
      const response = await source.fetchSummary(fieldName, { refresh: true });
      await mutate(source.getKey(fieldName), response, { revalidate: false });
    }),
  );
  return results.every((result) => result.status === 'fulfilled');
}

/**
 * Returns the suggested values for a value input, excluding values already chosen in other inputs of the same filter.
 */
export function getSuggestedValues(
  summary: FieldSummary | undefined,
  excludeValues: ReadonlyArray<string>,
): FieldValueCount[] {
  if (summary?.type !== 'exemplars') return [];
  const excluded = new Set(excludeValues);
  return summary.values.filter((v) => !excluded.has(v.value));
}

/** Formats an extent bound for display; timestamps are shown as their date to match the date inputs. */
export function formatExtentValue(value: number | string): string {
  if (typeof value === 'number') return value.toLocaleString();
  const isoTimestamp = /^(\d{4}-\d{2}-\d{2})T/.exec(value);
  return isoTimestamp ? isoTimestamp[1] : value;
}
