'use client';

import { Text } from '@radix-ui/themes';
import { DataType, FieldSummary, Filter } from '@/api/methods.schemas';
import { BooleanFilter } from '@/components/features/experiments/querybuilder/boolean-filter-input';
import { StringFilter } from '@/components/features/experiments/querybuilder/string-filter-input';
import { NumericFilter } from '@/components/features/experiments/querybuilder/numeric-filter-input';
import { BigIntFilter } from '@/components/features/experiments/querybuilder/bigint-filter-input';
import { DateFilter } from '@/components/features/experiments/querybuilder/date-filter-input';
import { TypedFilter } from '@/components/features/experiments/querybuilder/utils';

export interface TypeSpecificFilterProps {
  dataType: DataType;
  filter: Filter;
  onChange: (filter: Filter) => void;
  summary?: FieldSummary;
  /** Id of the element describing the field's data. String filters show suggestions instead, so they don't use it. */
  'aria-describedby'?: string;
}

export function TypeSpecificFilter({
  dataType,
  filter,
  onChange,
  summary,
  'aria-describedby': ariaDescribedBy,
}: TypeSpecificFilterProps) {
  switch (dataType) {
    case 'boolean':
      return (
        <BooleanFilter filter={filter as TypedFilter<boolean>} onChange={onChange} aria-describedby={ariaDescribedBy} />
      );

    case 'character varying':
    case 'uuid':
      return (
        <StringFilter
          filter={filter as TypedFilter<string>}
          onChange={onChange}
          dataType={dataType}
          summary={summary}
        />
      );

    case 'bigint':
      return (
        <BigIntFilter
          filter={filter as TypedFilter<string>}
          onChange={onChange}
          dataType={dataType}
          aria-describedby={ariaDescribedBy}
        />
      );

    case 'integer':
    case 'double precision':
    case 'numeric':
      return (
        <NumericFilter
          filter={filter as TypedFilter<number>}
          onChange={onChange}
          dataType={dataType}
          aria-describedby={ariaDescribedBy}
        />
      );

    case 'date':
    case 'timestamp without time zone':
      return (
        <DateFilter
          filter={filter as TypedFilter<string>}
          onChange={onChange}
          dataType={dataType}
          aria-describedby={ariaDescribedBy}
        />
      );

    case 'json':
    case 'jsonb':
    case 'timestamp with time zone': // should support this
    case 'unknown':
    default:
      return <Text>Unknown data type: {dataType}</Text>;
  }
}
