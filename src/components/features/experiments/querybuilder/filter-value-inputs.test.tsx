import { act, useState } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Theme } from '@radix-ui/themes';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DataType, FieldSummary, Filter } from '@/api/methods.schemas';
import {
  ReportInvalidInputContext,
  useInvalidFilterInputs,
} from '@/components/features/experiments/querybuilder/invalid-filter-inputs';
import { FieldSummaryContext } from '@/components/features/experiments/querybuilder/field-summary';
import { FilterRow } from '@/components/features/experiments/querybuilder/filter-row';
import { StringValueInput } from '@/components/features/experiments/querybuilder/string-value-input';
import { TypeSpecificFilter } from '@/components/features/experiments/querybuilder/type-specific-filter-input';

let container: HTMLDivElement;
let root: Root;

const render = (node: React.ReactNode) => act(async () => root.render(<Theme>{node}</Theme>));

const typeText = (input: HTMLInputElement, text: string) =>
  act(async () => {
    input.focus();
    // Bypass React's value tracking, so that it sees a change.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe('number filter inputs', () => {
  let filter: Filter;
  let hasInvalidInputs: boolean;

  const TestFilter = ({ dataType, value }: { dataType: DataType; value: Filter['value'] }) => {
    const [current, setCurrent] = useState<Filter>({ field_name: 'age', relation: 'includes', value });
    const invalidInputs = useInvalidFilterInputs();
    filter = current;
    hasInvalidInputs = invalidInputs.hasInvalidInputs;
    return (
      <ReportInvalidInputContext.Provider value={invalidInputs.reportInvalidInput}>
        <TypeSpecificFilter dataType={dataType} filter={current} onChange={setCurrent} />
      </ReportInvalidInputContext.Provider>
    );
  };

  it.each<[DataType, Filter['value'], string]>([
    ['numeric', [0], '1,500'],
    ['numeric', [0], '1e999'],
    ['integer', [0], '12.9'],
    ['bigint', ['0'], '12.5'],
    ['bigint', ['0'], '0x10'],
  ])('reports %s text that is not a valid number (%#)', async (dataType, value, text) => {
    await render(<TestFilter dataType={dataType} value={value} />);
    const input = container.querySelector('input')!;

    await typeText(input, text);
    expect(hasInvalidInputs).toBe(true);
    expect(input.getAttribute('aria-invalid')).toBe('false');

    await act(async () => input.blur());
    expect(input.value).toBe(text);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    const errorId = input.getAttribute('aria-describedby')!;
    expect(document.getElementById(errorId)!.textContent).toMatch(/^Not a (whole )?number/);

    await typeText(input, '1500');
    expect(hasInvalidInputs).toBe(false);
    expect(input.getAttribute('aria-invalid')).toBe('false');
    expect(filter.value).toEqual([dataType === 'bigint' ? '1500' : 1500]);
  });

  it('accepts exponents, which small saved decimals are shown with', async () => {
    await render(<TestFilter dataType="numeric" value={[0.0000001]} />);
    const input = container.querySelector('input')!;
    expect(input.value).toBe('1e-7');
    expect(hasInvalidInputs).toBe(false);

    await typeText(input, '1e6');
    expect(hasInvalidInputs).toBe(false);
    expect(filter.value).toEqual([1000000]);
  });

  it('stops reporting an invalid input that is removed', async () => {
    await render(<TestFilter dataType="integer" value={[1, 2]} />);
    await typeText(container.querySelectorAll('input')[1], '2x');
    expect(hasInvalidInputs).toBe(true);

    await act(async () => container.querySelectorAll<HTMLElement>('[aria-label="Remove value"]')[1].click());
    expect(hasInvalidInputs).toBe(false);
    expect(filter.value).toEqual([1]);
  });
});

describe('FilterRow', () => {
  it.each<[string, FieldSummary]>([
    ['too many different values', { type: 'none', reason: 'high_cardinality' }],
    ['Range in data: 1 – 9', { type: 'extent', min: 1, max: 9, null_count: 0 }],
    ['Rows in data: 5 true, 3 false, 2 null', { type: 'boolean', true_count: 5, false_count: 3, null_count: 2 }],
  ])('shows the hint "%s"', async (text, summary) => {
    const source = {
      getKey: (fieldName: string) => [text, fieldName],
      fetchSummary: async () => ({ summary }),
    };
    await render(
      <FieldSummaryContext.Provider value={source}>
        <FilterRow
          filter={{ field_name: 'first_name', relation: 'includes', value: [''] }}
          availableOptions={[{ field_name: 'first_name', data_type: 'character varying' }]}
          isNewRow={false}
          onSelect={() => {}}
          onUpdate={() => {}}
          onRemove={() => {}}
        />
      </FieldSummaryContext.Provider>,
    );
    await vi.waitFor(() => expect(container.textContent).toContain(text));
  });
});

describe('StringValueInput', () => {
  const summary: FieldSummary = {
    type: 'exemplars',
    values: [{ value: 'US', count: 3 }],
    truncated: false,
    approx_distinct: 1,
  };
  const renderInput = (loaded?: FieldSummary) =>
    render(<StringValueInput value="" onChange={() => {}} summary={loaded} otherValues={[]} aria-label="Country" />);

  it('shows suggestions that load while the input has focus', async () => {
    await renderInput();
    await act(async () => container.querySelector('input')!.focus());
    await renderInput(summary);
    expect(document.querySelector('[role=listbox]')).not.toBeNull();
  });

  it('does not open suggestions that load after focus has left', async () => {
    await renderInput();
    await act(async () => container.querySelector('input')!.focus());
    await act(async () => container.querySelector('input')!.blur());
    await renderInput(summary);
    expect(document.querySelector('[role=listbox]')).toBeNull();
  });
});
