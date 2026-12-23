'use client';

import { Text } from '@radix-ui/themes';
import { FieldSummary, NoSummaryReason } from '@/api/methods.schemas';

const REASON_TEXT: Partial<Record<NoSummaryReason, string>> = {
  high_cardinality: 'No suggestions: this field has too many different values.',
  timeout: 'No suggestions: reading this field took too long.',
  too_large: 'No suggestions: this table is too large to read.',
  empty: 'No suggestions: this table has no rows.',
};

export interface NoSummaryHintProps {
  summary?: FieldSummary;
}

/** Shows why a field has no suggestions. */
export function NoSummaryHint({ summary }: NoSummaryHintProps) {
  const text = summary?.type === 'none' ? REASON_TEXT[summary.reason] : undefined;
  if (!text) return null;

  return (
    <Text size="1" color="gray">
      {text}
    </Text>
  );
}
