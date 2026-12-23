'use client';
import { useId } from 'react';
import { Box, Flex, Switch, Text } from '@radix-ui/themes';

interface EnableFieldSummariesFieldProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Lets a datasource opt in to, or out of, field summaries: the hints shown while building experiment filters. */
export const EnableFieldSummariesField = ({ checked, onChange }: EnableFieldSummariesFieldProps) => {
  const helpTextId = useId();

  return (
    <Box>
      <Text as="label" size="2" weight="bold">
        <Flex align="center" gap="2">
          <Switch size="1" checked={checked} onCheckedChange={onChange} aria-describedby={helpTextId} />
          Suggest filter values
        </Flex>
      </Text>
      <Text as="p" id={helpTextId} size="2" color="gray" mt="1">
        When you add a filter to an experiment, Evidential reads the field&apos;s most common values, range, or counts
        from your data warehouse and stores an encrypted copy of them.
      </Text>
    </Box>
  );
};
