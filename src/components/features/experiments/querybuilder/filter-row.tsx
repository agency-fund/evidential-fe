'use client';

import { useId } from 'react';
import { Box, Flex, Grid, IconButton, Text } from '@radix-ui/themes';
import { TrashIcon } from '@radix-ui/react-icons';
import { DataType, Filter } from '@/api/methods.schemas';
import { TypeSpecificFilter } from '@/components/features/experiments/querybuilder/type-specific-filter-input';
import { DataTypeBadge } from '@/components/ui/data-type-badge';
import { Combobox } from '@/components/ui/combobox';
import { useFieldSummary } from '@/components/features/experiments/querybuilder/field-summary';
import { BooleanCountsHint } from '@/components/features/experiments/querybuilder/boolean-counts-hint';
import { FieldExtentHint } from '@/components/features/experiments/querybuilder/field-extent-hint';
import { NoSummaryHint } from '@/components/features/experiments/querybuilder/no-summary-hint';

export interface FilterRowOption {
  field_name: string;
  data_type: DataType;
}

export interface FilterRowProps {
  filter: Filter;
  availableOptions: Array<FilterRowOption>;
  isNewRow: boolean;
  onSelect: (selectedOption: FilterRowOption) => void;
  onUpdate: (filterRowChange: Filter) => void;
  onRemove: () => void;
}

// We'll use this function for both option display and as as its unique key
const getSearchTextFromOption = (option: FilterRowOption) => option.field_name;

interface ComboboxRowProps {
  field_name: string;
  data_type: DataType;
}

const ComboboxRow = ({ field_name, data_type }: ComboboxRowProps) => {
  return (
    <Flex gap="2" align="center" justify="between" style={{ whiteSpace: 'nowrap' }}>
      <Text size="2">{field_name}</Text>
      <DataTypeBadge type={data_type} />
    </Flex>
  );
};

export function FilterRow({ filter, availableOptions, isNewRow, onSelect, onUpdate, onRemove }: FilterRowProps) {
  const exactMatchField = availableOptions.find((f) => f.field_name === filter.field_name);
  const summary = useFieldSummary(exactMatchField?.field_name);
  const hintId = useId();

  const handleComboboxChange = (value: string) => {
    // User selected the current value.
    if (value === filter.field_name) return;
    // Regardless of a selection or typing, we can use the value to look for an exact match given our usage.
    const exactMatch = availableOptions.find((opt) => opt.field_name === value);
    if (exactMatch) {
      onSelect(exactMatch);
    } else {
      // User input a non-exact match
      onUpdate({
        field_name: value,
        relation: 'includes',
        value: [],
      });
    }
  };

  return (
    <Grid columns={'2'} width={'auto'} gap={'3'}>
      <Flex gap={'2'} align={'start'}>
        <IconButton
          variant="soft"
          color="red"
          onClick={(e) => {
            e.preventDefault();
            onRemove();
          }}
        >
          <TrashIcon />
        </IconButton>

        <Combobox<FilterRowOption>
          value={filter.field_name}
          onChange={handleComboboxChange}
          options={availableOptions}
          getDisplayTextForOption={getSearchTextFromOption}
          getKeyForOption={getSearchTextFromOption}
          autoFocus={isNewRow}
          placeholder="Search fields..."
          noMatchText="No matching fields"
          rightSlot={exactMatchField && <DataTypeBadge type={exactMatchField.data_type} />}
          dropdownRow={({ option }) => <ComboboxRow field_name={option.field_name} data_type={option.data_type} />}
        />
      </Flex>

      {/* Filter options for the selected filter field or help text */}
      <Flex gap={'2'} align={'center'}>
        {exactMatchField ? (
          <Flex direction="column" gap="1">
            <TypeSpecificFilter
              key={`${filter.field_name}:${exactMatchField.data_type}`}
              dataType={exactMatchField.data_type}
              filter={filter}
              onChange={onUpdate}
              summary={summary}
              aria-describedby={hintId}
            />
            <Box id={hintId} display="contents">
              <FieldExtentHint summary={summary} />
              <BooleanCountsHint summary={summary} />
              <NoSummaryHint summary={summary} />
            </Box>
          </Flex>
        ) : filter.field_name === '' ? (
          <Text size="2" color="gray">
            ← Select a field or type the name
          </Text>
        ) : (
          <Text size="2" color="red">
            Invalid field
          </Text>
        )}
      </Flex>
    </Grid>
  );
}
