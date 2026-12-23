'use client';

import Link from 'next/link';
import { Text } from '@radix-ui/themes';

export interface SuggestionsOffNoteProps {
  datasourceId: string;
}

/** Explains why filters have no suggestions. */
export function SuggestionsOffNote({ datasourceId }: SuggestionsOffNoteProps) {
  return (
    <Text size="1" color="gray">
      Suggestions are off for this datasource. Turn them on in{' '}
      <Link href={`/datasources/${datasourceId}`} target="_blank" rel="noopener noreferrer">
        datasource settings (opens in a new tab)
      </Link>
      .
    </Text>
  );
}
