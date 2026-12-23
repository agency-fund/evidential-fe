'use client';

import { Text } from '@radix-ui/themes';
import { FieldSummary } from '@/api/methods.schemas';

export interface BooleanCountsHintProps {
  summary?: FieldSummary;
}

/** Shows how many rows have each value of a boolean field. Informational only. */
export function BooleanCountsHint({ summary }: BooleanCountsHintProps) {
  if (summary?.type !== 'boolean') return null;

  return (
    <Text size="1" color="gray">
      Rows in data: {summary.true_count.toLocaleString()} true, {summary.false_count.toLocaleString()} false,{' '}
      {summary.null_count.toLocaleString()} null
    </Text>
  );
}
