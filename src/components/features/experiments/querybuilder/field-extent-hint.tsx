'use client';

import { Text } from '@radix-ui/themes';
import { FieldSummary } from '@/api/methods.schemas';
import { formatExtentValue } from '@/components/features/experiments/querybuilder/field-summary';

export interface FieldExtentHintProps {
  summary?: FieldSummary;
}

/** Shows the range of values found in the data for a numeric or date field. Informational only. */
export function FieldExtentHint({ summary }: FieldExtentHintProps) {
  if (summary?.kind !== 'extent' || summary.min === null || summary.max === null) return null;

  return (
    <Text size="1" color="gray">
      Range in data: {formatExtentValue(summary.min)} – {formatExtentValue(summary.max)}
    </Text>
  );
}
