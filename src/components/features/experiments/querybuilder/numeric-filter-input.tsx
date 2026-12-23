'use client';

import { Flex, Select, Text } from '@radix-ui/themes';
import { DataType, Filter } from '@/api/methods.schemas';
import {
  createDefaultValueForOperator,
  operatorToRelation,
  TypedFilter,
  BETWEEN_BASED_OPS,
  BETWEEN_WITH_NULL_LENGTH,
} from '@/components/features/experiments/querybuilder/utils';
import React, { useState } from 'react';
import { IncludeNullButton } from '@/components/features/experiments/querybuilder/include-null-button';
import { AddValueButton } from '@/components/features/experiments/querybuilder/add-value-button';
import { NumberValueInput } from '@/components/features/experiments/querybuilder/number-value-input';
import { RemoveValueButton } from '@/components/features/experiments/querybuilder/remove-value-button';

export interface NumericFilterProps {
  filter: Filter & TypedFilter<number>;
  onChange: (filter: Filter) => void;
  dataType: DataType;
  /** Id of the hint about the field's data. */
  'aria-describedby'?: string;
}

export function NumericFilter({ filter, onChange, dataType, 'aria-describedby': ariaDescribedBy }: NumericFilterProps) {
  // Initialize operator state based on filter configuration
  const [operator, setOperator] = useState(() => {
    if (filter.relation === 'between') {
      if (filter.value[0] !== null && filter.value[1] === null) return 'gte';
      if (filter.value[0] === null && filter.value[1] !== null) return 'lte';
      return 'between';
    }
    if (filter.relation === 'excludes') {
      return 'not-in-list';
    }
    // Default for includes relation
    return 'in-list';
  });

  // String-based input states for each possible input field
  const [greaterThanValue, setGreaterThanValue] = useState(() =>
    filter.value[0] !== null ? String(filter.value[0]) : '',
  );
  const [lessThanValue, setLessThanValue] = useState(() => (filter.value[1] !== null ? String(filter.value[1]) : ''));
  const [betweenMinValue, setBetweenMinValue] = useState(() =>
    filter.value[0] !== null ? String(filter.value[0]) : '',
  );
  const [betweenMaxValue, setBetweenMaxValue] = useState(() =>
    filter.value[1] !== null ? String(filter.value[1]) : '',
  );
  const [listValues, setListValues] = useState<string[]>(() => filter.value.filter((v) => v !== null).map(String));

  const includesNull = BETWEEN_BASED_OPS.has(operator)
    ? filter.value.length === BETWEEN_WITH_NULL_LENGTH && filter.value[2] === null
    : filter.value.includes(null);
  const includesNullValue = includesNull ? [null] : [];

  const handleOperatorChange = (newOperator: string) => {
    const relation = operatorToRelation(newOperator);
    const defaultValue = createDefaultValueForOperator(newOperator, dataType);

    setOperator(newOperator);
    if (newOperator === 'gte') {
      setGreaterThanValue(defaultValue[0] !== null ? String(defaultValue[0]) : '');
    } else if (newOperator === 'lte') {
      setLessThanValue(defaultValue[1] !== null ? String(defaultValue[1]) : '');
    } else if (newOperator === 'between') {
      setBetweenMinValue(defaultValue[0] !== null ? String(defaultValue[0]) : '');
      setBetweenMaxValue(defaultValue[1] !== null ? String(defaultValue[1]) : '');
    } else {
      setListValues(defaultValue.filter((value) => value !== null).map(String));
    }
    onChange({
      ...filter,
      relation,
      value: defaultValue,
    });
  };

  const isInteger = dataType === 'integer' || dataType === 'bigint';

  const parseValue = (inputValue: string): number | null => {
    // Allow empty string to be treated as a special case
    if (inputValue.trim() === '' || inputValue === '-') {
      return null;
    }

    // Check if the input is a valid number string
    // String() formats very small and large numbers with an exponent.
    const isValidNumber = (isInteger ? /^-?\d+$/ : /^-?\d*\.?\d*(e[+-]?\d+)?$/i).test(inputValue);
    if (!isValidNumber) {
      return null;
    }

    const parsedValue = isInteger ? parseInt(inputValue, 10) : parseFloat(inputValue);

    // "." parses to NaN and "1e999" to Infinity.
    return Number.isFinite(parsedValue) ? parsedValue : null;
  };

  // A blank input is not invalid, because it gets a default value on blur.
  const isInvalidDraft = (inputValue: string): boolean =>
    inputValue.trim() !== '' && inputValue !== '-' && parseValue(inputValue) === null;

  const errorText = isInteger
    ? 'Not a whole number. Use only digits, like 1500.'
    : 'Not a number. Use only digits and a decimal point, like 1500.5.';

  const handleListValueChange = (index: number, inputValue: string) => {
    // Update the string state
    const newListValues = [...listValues];
    newListValues[index] = inputValue;
    setListValues(newListValues);

    // Parse and update the actual filter if valid
    const parsedValue = parseValue(inputValue);
    if (parsedValue !== null) {
      const nonNullValues = filter.value.filter((v) => v !== null);
      const newNonNullValues = [...nonNullValues];
      newNonNullValues[index] = parsedValue;

      onChange({
        ...filter,
        value: [...newNonNullValues, ...includesNullValue],
      });
    }
  };

  const addValueForListBasedOp = (e: React.MouseEvent) => {
    e.preventDefault();
    const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;

    // Update string state
    setListValues([...listValues, String(defaultValue)]);

    // Update filter
    onChange({
      ...filter,
      value: [...filter.value.filter((v) => v !== null), defaultValue, ...includesNullValue],
    });
  };

  // Keeps listValues in sync with filter.value. Assumes that there can only be at most one null
  // value in the filter.value list as managed by the 'Include NULL' button.
  const removeValueForListBasedOp = (index: number, e: React.MouseEvent) => {
    e.preventDefault();
    // Derive new display string state
    let newListValues = listValues.filter((_, i) => i !== index);

    // Derive new filter.value state
    // First remove any null value if it exists, in case it was added in some arbitrary position.
    const nonNullFilterValues = filter.value.filter((v) => v !== null);
    // Next remove the value at the given index from the non-null values, as it is safe to assume
    // the ordering now is aligned with the old listValues.
    let newNonNullFilterValues = nonNullFilterValues.filter((_, i) => i !== index);

    // Don't allow removing all values (unless NULL is included) - add a default
    if (newNonNullFilterValues.length === 0 && !includesNull) {
      const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;
      newListValues = [String(defaultValue)];
      newNonNullFilterValues = [defaultValue];
    }

    // Finally update display state and filter.value state
    setListValues(newListValues);
    onChange({
      ...filter,
      value: [...newNonNullFilterValues, ...includesNullValue],
    });
  };

  // Between-based operators can't express "only NULL", so removing the value(s) while NULL is
  // included switches to an 'Is one of' list holding only NULL.
  const removeValueForBetweenBasedOp = (e: React.MouseEvent) => {
    e.preventDefault();
    setOperator('in-list');
    setListValues([]);
    onChange({ ...filter, relation: 'includes', value: [null] });
  };

  const handleNullChange = (includeNull: boolean) => {
    let baseValues: (number | null)[];
    if (BETWEEN_BASED_OPS.has(operator)) {
      // Ensure we have valid values for between-based operators
      const val0 = filter.value[0] !== undefined ? filter.value[0] : null;
      const val1 = filter.value[1] !== undefined ? filter.value[1] : null;
      baseValues = [val0, val1];
    } else {
      baseValues = filter.value.filter((v) => v !== null);
    }
    const newValues = includeNull ? [...baseValues, null] : baseValues;
    onChange({ ...filter, value: newValues });
  };

  const renderValueInputs = () => {
    switch (operator) {
      case 'gte':
        return (
          <Flex direction="column" gap="1">
            <Flex gap="1" align="center">
              <NumberValueInput
                aria-label={`Minimum for ${filter.field_name}`}
                aria-describedby={ariaDescribedBy}
                value={greaterThanValue}
                isInvalid={isInvalidDraft(greaterThanValue)}
                errorText={errorText}
                onChange={(inputValue) => {
                  setGreaterThanValue(inputValue);

                  const parsedValue = parseValue(inputValue);
                  if (parsedValue !== null) {
                    onChange({ ...filter, value: [parsedValue, null, ...includesNullValue] });
                  }
                }}
                onBlur={() => {
                  // On blur, if the field is empty, set a default value
                  if (greaterThanValue.trim() === '' || greaterThanValue === '-') {
                    const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;
                    setGreaterThanValue(String(defaultValue));
                    onChange({ ...filter, value: [defaultValue, null, ...includesNullValue] });
                  }
                }}
              />
              {/* Only show the remove button if null is included, since we allow a single null value. */}
              {includesNull ? <RemoveValueButton onClick={removeValueForBetweenBasedOp} /> : null}
            </Flex>
            <IncludeNullButton checked={includesNull} onChange={handleNullChange} minWidth="176px" />
          </Flex>
        );

      case 'lte':
        return (
          <Flex direction="column" gap="1">
            <Flex gap="1" align="center">
              <NumberValueInput
                aria-label={`Maximum for ${filter.field_name}`}
                aria-describedby={ariaDescribedBy}
                value={lessThanValue}
                isInvalid={isInvalidDraft(lessThanValue)}
                errorText={errorText}
                onChange={(inputValue) => {
                  setLessThanValue(inputValue);

                  const parsedValue = parseValue(inputValue);
                  if (parsedValue !== null) {
                    onChange({ ...filter, value: [null, parsedValue, ...includesNullValue] });
                  }
                }}
                onBlur={() => {
                  // On blur, if the field is empty, set a default value
                  if (lessThanValue.trim() === '' || lessThanValue === '-') {
                    const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;
                    setLessThanValue(String(defaultValue));
                    onChange({ ...filter, value: [null, defaultValue, ...includesNullValue] });
                  }
                }}
              />
              {/* Only show the remove button if null is included, since we allow a single null value. */}
              {includesNull ? <RemoveValueButton onClick={removeValueForBetweenBasedOp} /> : null}
            </Flex>
            <IncludeNullButton checked={includesNull} onChange={handleNullChange} minWidth="176px" />
          </Flex>
        );

      case 'between':
        return (
          <Flex direction="column" gap="1">
            <Flex gap="2" align="center">
              <NumberValueInput
                aria-label={`Minimum for ${filter.field_name}`}
                aria-describedby={ariaDescribedBy}
                value={betweenMinValue}
                isInvalid={isInvalidDraft(betweenMinValue)}
                errorText={errorText}
                onChange={(inputValue) => {
                  setBetweenMinValue(inputValue);

                  const parsedValue = parseValue(inputValue);
                  if (parsedValue !== null) {
                    onChange({ ...filter, value: [parsedValue, filter.value[1], ...includesNullValue] });
                  }
                }}
                onBlur={() => {
                  // On blur, if the field is empty, set a default value
                  if (betweenMinValue.trim() === '' || betweenMinValue === '-') {
                    const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;
                    setBetweenMinValue(String(defaultValue));
                    onChange({ ...filter, value: [defaultValue, filter.value[1], ...includesNullValue] });
                  }
                }}
              />
              <Text>and</Text>
              <NumberValueInput
                aria-label={`Maximum for ${filter.field_name}`}
                aria-describedby={ariaDescribedBy}
                value={betweenMaxValue}
                isInvalid={isInvalidDraft(betweenMaxValue)}
                errorText={errorText}
                onChange={(inputValue) => {
                  setBetweenMaxValue(inputValue);

                  const parsedValue = parseValue(inputValue);
                  if (parsedValue !== null) {
                    onChange({ ...filter, value: [filter.value[0], parsedValue, ...includesNullValue] });
                  }
                }}
                onBlur={() => {
                  // On blur, if the field is empty, set a default value
                  if (betweenMaxValue.trim() === '' || betweenMaxValue === '-') {
                    const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;
                    setBetweenMaxValue(String(defaultValue));
                    onChange({ ...filter, value: [filter.value[0], defaultValue, ...includesNullValue] });
                  }
                }}
              />
              {/* Only show the remove button if null is included, since we allow a single null value. */}
              {includesNull ? <RemoveValueButton onClick={removeValueForBetweenBasedOp} /> : null}
            </Flex>
            <IncludeNullButton checked={includesNull} onChange={handleNullChange} minWidth="375px" />
          </Flex>
        );

      case 'in-list':
      case 'not-in-list':
        const nonNullValues = filter.value.filter((v) => v !== null);

        return (
          <Flex direction="column" gap="1">
            {listValues.map((val, idx) => (
              <Flex key={idx} gap="1" align="center">
                <NumberValueInput
                  aria-label={
                    listValues.length > 1
                      ? `Value ${idx + 1} for ${filter.field_name}`
                      : `Value for ${filter.field_name}`
                  }
                  aria-describedby={ariaDescribedBy}
                  value={val}
                  isInvalid={isInvalidDraft(val)}
                  errorText={errorText}
                  onChange={(inputValue) => handleListValueChange(idx, inputValue)}
                  onBlur={() => {
                    // On blur, if the field is empty, set a default value
                    if (listValues[idx].trim() === '' || listValues[idx] === '-') {
                      const defaultValue = dataType === 'integer' || dataType === 'bigint' ? 0 : 0.0;
                      const newListValues = [...listValues];
                      newListValues[idx] = String(defaultValue);
                      setListValues(newListValues);

                      const newFilterValues = [...nonNullValues];
                      newFilterValues[idx] = defaultValue;
                      onChange({
                        ...filter,
                        value: [...newFilterValues, ...includesNullValue],
                      });
                    }
                  }}
                />
                {/* Keep at least one value; NULL alone is enough. */}
                {nonNullValues.length > 1 || includesNull ? (
                  <RemoveValueButton onClick={(e) => removeValueForListBasedOp(idx, e)} />
                ) : null}
              </Flex>
            ))}

            <IncludeNullButton
              checked={includesNull}
              onChange={handleNullChange}
              singularValue={listValues.length === 0}
              minWidth="176px"
            />

            {/* Always show add button for list operators, even when no values */}
            <AddValueButton minWidth="176px" onClick={addValueForListBasedOp} />
          </Flex>
        );

      default:
        return null;
    }
  };

  return (
    <Flex gap="2" wrap="wrap">
      <Select.Root value={operator} onValueChange={handleOperatorChange}>
        <Select.Trigger style={{ width: 128 }} />
        <Select.Content>
          <Select.Item value="in-list">Is one of</Select.Item>
          <Select.Item value="not-in-list">is not one of</Select.Item>
          <Select.Item value="gte">&#x2265;</Select.Item>
          <Select.Item value="lte">&#x2264;</Select.Item>
          <Select.Item value="between">Between</Select.Item>
        </Select.Content>
      </Select.Root>

      {renderValueInputs()}
    </Flex>
  );
}
