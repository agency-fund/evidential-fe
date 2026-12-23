'use client';

import { Flex, IconButton, Text, Tooltip } from '@radix-ui/themes';
import { ReloadIcon } from '@radix-ui/react-icons';
import { useState } from 'react';
import {
  FieldSummarySource,
  refreshFieldSummaries,
} from '@/components/features/experiments/querybuilder/field-summary';

export interface RefreshSummariesButtonProps {
  source: FieldSummarySource;
  /** The fields used in the current filters. The button is disabled when there are none. */
  fieldNames: ReadonlyArray<string>;
}

/** Reloads the suggestions of the fields in use from the data warehouse. */
export function RefreshSummariesButton({ source, fieldNames }: RefreshSummariesButtonProps) {
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);

  const handleClick = async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    setFailed(false);
    const succeeded = await refreshFieldSummaries(source, fieldNames);
    setFailed(!succeeded);
    setIsRefreshing(false);
  };

  return (
    <Flex align="center" gap="2">
      {/* The tooltip repeats the button's label, so drop the description Radix adds to avoid announcing it twice. */}
      <Tooltip content="Refresh filter suggestions">
        <IconButton
          type="button"
          size="2"
          variant="soft"
          aria-label="Refresh filter suggestions"
          aria-describedby={undefined}
          onClick={handleClick}
          loading={isRefreshing}
          // Not `disabled` while loading, which would drop keyboard focus; handleClick ignores the extra clicks.
          aria-disabled={isRefreshing || undefined}
          disabled={fieldNames.length === 0}
        >
          <ReloadIcon />
        </IconButton>
      </Tooltip>
      {/* Always rendered, because screen readers only announce changes to a live region that already exists. */}
      <Text size="1" color="red" role="status">
        {failed ? 'Some suggestions could not be refreshed.' : null}
      </Text>
    </Flex>
  );
}
