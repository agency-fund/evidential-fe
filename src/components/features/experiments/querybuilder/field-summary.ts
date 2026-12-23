'use client';

import { createContext, useContext } from 'react';
import useSWR, { Key, mutate } from 'swr';
import {
  FieldSummary,
  FieldValueCount,
  InspectFieldInDatasourceParams,
  InspectFieldResponse,
} from '@/api/methods.schemas';

/** How to fetch field summaries. Supplied by the page, so the query builder stays independent of the API. */
export interface FieldSummarySource {
  getKey: (fieldName: string) => Key;
  fetchSummary: (fieldName: string, params?: InspectFieldInDatasourceParams) => Promise<InspectFieldResponse>;
}

/** When no source is provided, filters render without suggestions. */
export const FieldSummaryContext = createContext<FieldSummarySource | null>(null);

/** Returns the summary of a field, or undefined while it loads or if it fails. */
export function useFieldSummary(fieldName: string | undefined): FieldSummary | undefined {
  const source = useContext(FieldSummaryContext);
  const key = source && fieldName ? source.getKey(fieldName) : null;
  // Fetch once per session, because a fetch may query the data warehouse.
  const { data } = useSWR(key, () => (source && fieldName ? source.fetchSummary(fieldName) : undefined), {
    revalidateIfStale: false,
    revalidateOnFocus: false,
    revalidateOnReconnect: false,
    shouldRetryOnError: false,
  });
  return data?.summary;
}

/** Recomputes the summaries of the named fields. Returns whether every request succeeded. */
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

/** Returns the suggested values, without those chosen in the filter's other inputs. */
export function getSuggestedValues(
  summary: FieldSummary | undefined,
  excludeValues: ReadonlyArray<string>,
): FieldValueCount[] {
  if (summary?.type !== 'exemplars') return [];
  const excluded = new Set(excludeValues);
  return summary.values.filter((v) => !excluded.has(v.value));
}

// The default of 3 decimals would show 0.0001 as 0.
const EXTENT_NUMBER_FORMAT = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 3,
  maximumSignificantDigits: 6,
  roundingPriority: 'morePrecision',
});

/** Formats an extent bound for display. Timestamps are shown as dates, like in the date inputs. */
export function formatExtentValue(value: number | string): string {
  if (typeof value === 'number') return EXTENT_NUMBER_FORMAT.format(value);
  const isoTimestamp = /^(\d{4}-\d{2}-\d{2})T/.exec(value);
  return isoTimestamp ? isoTimestamp[1] : value;
}
