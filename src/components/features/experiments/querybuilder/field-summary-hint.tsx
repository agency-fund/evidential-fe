'use client';

import { Text } from '@radix-ui/themes';
import { FieldSummary, NoSummaryReason } from '@/api/methods.schemas';
import { formatExtentValue } from '@/components/features/experiments/querybuilder/field-summary';

const NO_SUMMARY_TEXT: Partial<Record<NoSummaryReason, string>> = {
  high_cardinality: 'No suggestions: this field has too many different values.',
  timeout: 'No suggestions: reading this field took too long.',
  too_large: 'No suggestions: this table is too large to read.',
  empty: 'No suggestions: this table has no rows.',
};

const getHintText = (summary: FieldSummary): string | undefined => {
  switch (summary.type) {
    case 'extent':
      if (summary.min === null || summary.max === null) return undefined;
      return `Range in data: ${formatExtentValue(summary.min)} – ${formatExtentValue(summary.max)}`;
    case 'boolean':
      return `Rows in data: ${summary.true_count.toLocaleString()} true, ${summary.false_count.toLocaleString()} false, ${summary.null_count.toLocaleString()} null`;
    case 'none':
      return NO_SUMMARY_TEXT[summary.reason];
    case 'exemplars':
      return undefined;
  }
};

export interface FieldSummaryHintProps {
  id: string;
  summary?: FieldSummary;
}

/** Shows a field's range or counts, or why it has no suggestions. */
export function FieldSummaryHint({ id, summary }: FieldSummaryHintProps) {
  const text = summary && getHintText(summary);
  if (!text) return null;

  return (
    <Text id={id} size="1" color="gray">
      {text}
    </Text>
  );
}
