'use client';

import { Flex, Select } from '@radix-ui/themes';
import { Filter } from '@/api/methods.schemas';
import { TypedFilter } from '@/components/features/experiments/querybuilder/utils';
import { IncludeNullButton } from '@/components/features/experiments/querybuilder/include-null-button';
import { AddValueButton } from '@/components/features/experiments/querybuilder/add-value-button';
import { RemoveValueButton } from '@/components/features/experiments/querybuilder/remove-value-button';

export interface BooleanFilterProps {
  filter: Filter & TypedFilter<boolean>;
  onChange: (filter: Filter) => void;
  /** Id of the element describing the field's data, linked to the value inputs. */
  'aria-describedby'?: string;
}

export function BooleanFilter({ filter, onChange, 'aria-describedby': ariaDescribedBy }: BooleanFilterProps) {
  const nonNullValues = filter.value.filter((v) => v !== null);
  const hasTrue = filter.value.some((v) => v === true);
  const includesNull = filter.value.some((v) => v === null);
  const operator = filter.relation === 'excludes' ? 'is-not' : 'is';

  const handleOperatorChange = (newOperator: string) => {
    onChange({
      ...filter,
      relation: newOperator === 'is-not' ? 'excludes' : 'includes',
    });
  };

  const handleValueChange = (newValue: boolean) => {
    onChange({
      ...filter,
      value: includesNull ? [newValue, null] : [newValue],
    });
  };

  const addValue = (e: React.MouseEvent) => {
    e.preventDefault();
    // Add a default boolean value (true) when none exists
    onChange({
      ...filter,
      value: includesNull ? [true, null] : [true],
    });
  };

  const removeValue = (e: React.MouseEvent) => {
    e.preventDefault();
    // Remove the non-null value, leaving only null
    onChange({
      ...filter,
      value: [null],
    });
  };

  const handleNullChange = (includeNull: boolean) => {
    const value = filter.value.filter((v) => v !== null);
    const newValue = includeNull ? [...value, null] : value;
    onChange({
      ...filter,
      value: newValue,
    });
  };

  const renderValueInputs = () => {
    if (nonNullValues.length > 0) {
      return (
        <Flex direction="column" gap="1">
          <Flex gap="1" align="center">
            <Select.Root value={hasTrue ? 'true' : 'false'} onValueChange={(v) => handleValueChange(v === 'true')}>
              <Select.Trigger aria-describedby={ariaDescribedBy} style={{ width: 128 }} />
              <Select.Content>
                <Select.Item value="true">True</Select.Item>
                <Select.Item value="false">False</Select.Item>
              </Select.Content>
            </Select.Root>

            {/* Only show the remove button if null is included */}
            {includesNull ? <RemoveValueButton onClick={removeValue} /> : null}
          </Flex>

          <IncludeNullButton checked={includesNull} onChange={handleNullChange} minWidth="128px" />
        </Flex>
      );
    }

    /* Also show "Add value" button when there are no non-null values */
    return (
      <Flex direction="column" gap="1">
        <IncludeNullButton checked={includesNull} onChange={handleNullChange} minWidth="128px" singularValue={true} />

        <AddValueButton minWidth="128px" onClick={addValue} />
      </Flex>
    );
  };

  return (
    <Flex gap="2" wrap="wrap">
      <Select.Root value={operator} onValueChange={handleOperatorChange}>
        <Select.Trigger style={{ width: 128 }} />
        <Select.Content>
          <Select.Item value="is">Is</Select.Item>
          <Select.Item value="is-not">Is not</Select.Item>
        </Select.Content>
      </Select.Root>

      {renderValueInputs()}
    </Flex>
  );
}
