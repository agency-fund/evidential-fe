'use client';

import { Flex, Text } from '@radix-ui/themes';
import { Combobox } from '@/components/ui/combobox';
import { FieldSummary, FieldValueCount } from '@/api/methods.schemas';
import { getSuggestedValues } from '@/components/features/experiments/querybuilder/field-summary';

const getValue = (option: FieldValueCount) => option.value;

interface SuggestionRowProps {
  option: FieldValueCount;
}

const SuggestionRow = ({ option }: SuggestionRowProps) => {
  return (
    <Flex gap="3" align="center" justify="between" style={{ whiteSpace: 'nowrap' }}>
      {option.value === '' ? (
        <Text size="2" color="gray">
          (empty)
        </Text>
      ) : (
        <Text size="2">{option.value}</Text>
      )}
      <Text size="1" color="gray">
        {option.count.toLocaleString()}
      </Text>
    </Flex>
  );
};

export interface StringValueInputProps {
  value: string;
  onChange: (value: string) => void;
  summary?: FieldSummary;
  /** Values chosen in the filter's other inputs, hidden from the suggestions. */
  otherValues: ReadonlyArray<string>;
  /** Accessible name for the input, which has no visible label. */
  'aria-label': string;
}

/**
 * A free-text input for a string filter value that suggests values found in the data. Suggestions never restrict
 * input: any typed value is accepted.
 */
export function StringValueInput({
  value,
  onChange,
  summary,
  otherValues,
  'aria-label': ariaLabel,
}: StringValueInputProps) {
  const suggestions = getSuggestedValues(summary, otherValues);

  return (
    <Combobox<FieldValueCount>
      value={value}
      onChange={onChange}
      options={suggestions}
      getDisplayTextForOption={getValue}
      getKeyForOption={getValue}
      placeholder=""
      noMatchText={null}
      allowFreeText
      leftSlot={false}
      minWidth="20ch"
      aria-label={ariaLabel}
      dropdownRow={({ option }) => <SuggestionRow option={option} />}
    />
  );
}
