'use client';

import Link from 'next/link';
import { Text } from '@radix-ui/themes';

export interface SuggestionsNoteProps {
  datasourceId: string;
  enabled: boolean;
}

/** Says whether filters have suggestions, and links to where to change that. */
export function SuggestionsNote({ datasourceId, enabled }: SuggestionsNoteProps) {
  return (
    <Text size="1" color="gray">
      Suggestions are {enabled ? 'on' : 'off'} for this datasource. Turn them {enabled ? 'off' : 'on'} in{' '}
      <Link href={`/datasources/${datasourceId}`} target="_blank" rel="noopener noreferrer">
        datasource settings (opens in a new tab)
      </Link>
      .
    </Text>
  );
}
