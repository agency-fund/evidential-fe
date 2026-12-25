'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Box, Flex, Popover, ScrollArea, Text, TextField } from '@radix-ui/themes';
import { MagnifyingGlassIcon } from '@radix-ui/react-icons';

/**
 * Returns a predicate to filter based on a case-insensitive substring match with the search text.
 *
 * `offset` can be used to let a findIndex() scan past some known match to detect non-uniqueness.
 */
const makeOptionFilter = <TOption = string,>(
  searchText: string,
  getDisplayTextForOption: (option: TOption) => string,
  offset = 0,
) => {
  const lowerSearch = searchText.toLowerCase();
  return (option: TOption, index: number) =>
    index >= offset && getDisplayTextForOption(option).toLowerCase().includes(lowerSearch);
};

/** Filter options down to those whose display contains `text` (both normalized). */
const filterOptions = <TOption = string,>(
  text: string,
  options: TOption[],
  getDisplayTextForOption: (option: TOption) => string,
) => {
  if (!text) return options;
  return options.filter(makeOptionFilter(text, getDisplayTextForOption));
};

export interface DropdownRowProps<TOption> {
  option: TOption;
  isHighlighted: boolean;
  index: number;
}

type DropdownRow<TOption = string> = (props: DropdownRowProps<TOption>) => React.ReactNode;

interface DefaultComboboxRowProps {
  optionText: string;
}

const DefaultComboboxRow = ({ optionText }: DefaultComboboxRowProps) => {
  return (
    <Flex gap="2" align="center" justify="between" style={{ whiteSpace: 'nowrap' }}>
      <Text size="2">{optionText}</Text>
    </Flex>
  );
};

export interface ComboboxProps<TOption = string, TKey extends React.Key = string> {
  /** The current input value. */
  value: string;

  /**
   * Called on every input change (typing or selection).
   *
   * For selection, `value` is the text of the selected item, `key` the corresponding item's key.
   *
   * For typing, `value` is the text typed by the user, while `key` is only set when:
   *   - exactly one option's display value contains `value` (case-insensitive), AND
   *   - that option's display value equals `value` (case-sensitive).
   * Otherwise, `key` is undefined.
   *
   * This is designed to prevent inadvertent auto-selection if there were more than one option still
   * visible given the current search value.  (Note that this is stricter than the filtered
   * autosuggest behavior, which is a case-insensitive substring match.)
   */
  onChange: (value: string, key?: TKey) => void;

  /**
   * Whether the user's input value should apply as a case-insensitive filter to the selected
   * options. Defaults to true.
   * */
  shouldFilter?: boolean;

  /** Whether any typed text is valid. If so, Enter does not select the only matching option. Defaults to false. */
  allowFreeText?: boolean;

  /** The array of items to present */
  options: TOption[];
  /**
   * Returns the text to display for an option (used for filtering and display).
   */
  getDisplayTextForOption: (option: TOption) => string;
  /**
   * Returns a unique key/identifier for an option (used for React keys).
   */
  getKeyForOption: (option: TOption) => TKey;

  /** Whether to focus on the search box. */
  autoFocus?: boolean;
  /** Accessible name for the input. Required when there is no visible label associated with it. */
  'aria-label'?: string;
  placeholder?: string;
  /** Text shown when no options match. Pass `null` to hide the dropdown instead. */
  noMatchText?: string | null;
  /**
   * Component to display to the left side of the search box. Defaults to a magnifying glass icon. Pass `false` to
   * omit it.
   */
  leftSlot?: React.ReactNode;
  /** Component to display to the right side of the search box. */
  rightSlot?: React.ReactNode;

  /** The element to render for each selectable/searchable row. */
  dropdownRow?: DropdownRow<TOption>;

  // Optional styling/layout
  minWidth?: string;
  maxHeight?: string;
  disabled?: boolean;
}

/**
 * Controlled combobox with a text input and a dropdown list of options.
 * Parent owns the input value via value/onChange props.
 */
export function Combobox<TOption = string, TKey extends React.Key = string>({
  value,
  onChange,
  options,
  getDisplayTextForOption,
  getKeyForOption,
  autoFocus = false,
  placeholder = 'Search...',
  noMatchText = 'No matching options',
  leftSlot,
  rightSlot,
  dropdownRow,
  minWidth = '200px',
  maxHeight = '200px',
  disabled = false,
  shouldFilter = true,
  allowFreeText = false,
  'aria-label': ariaLabel,
}: ComboboxProps<TOption, TKey>) {
  const listboxId = useId();
  const getOptionId = (index: number) => `${listboxId}-option-${index}`;
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [popoverHighlightedKey, setPopoverHighlightedKey] = useState<TKey | null>(null);
  const popoverItemRefs = useRef<(HTMLDivElement | null)[]>([]);

  // Filter options based on case-insensitive substring match with the input value
  const filteredOptions = filterOptions(shouldFilter ? value : '', options, getDisplayTextForOption);
  const popoverHighlightedIndex =
    popoverHighlightedKey === null
      ? -1
      : filteredOptions.findIndex((option) => getKeyForOption(option) === popoverHighlightedKey);

  // Scroll highlighted item into view
  useEffect(() => {
    if (popoverHighlightedIndex >= 0 && popoverItemRefs.current[popoverHighlightedIndex]) {
      popoverItemRefs.current[popoverHighlightedIndex]?.scrollIntoView({
        block: 'nearest',
      });
    }
  }, [popoverHighlightedIndex]);

  // Handler for selecting an option from dropdown (click or Enter)
  const handleSelect = (option: TOption) => {
    if (disabled) return;
    setIsPopoverOpen(false);
    setPopoverHighlightedKey(null);
    onChange(getDisplayTextForOption(option), getKeyForOption(option));
  };

  // Search box handler for input changes
  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (disabled) return;
    setIsPopoverOpen(true);
    setPopoverHighlightedKey(null);
    const newValue = e.target.value;
    const firstIndex = options.findIndex(makeOptionFilter(newValue, getDisplayTextForOption, 0));
    const secondIndex =
      firstIndex === -1 ? -1 : options.findIndex(makeOptionFilter(newValue, getDisplayTextForOption, firstIndex + 1));
    // Exact match is on the raw texts, not normalized!
    const exactMatch =
      firstIndex >= 0 && secondIndex < 0 && getDisplayTextForOption(options[firstIndex]) === newValue
        ? options[firstIndex]
        : undefined;
    onChange(newValue, exactMatch ? getKeyForOption(exactMatch) : undefined);
  };

  // Search box handler for keyboard navigation
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (disabled) return;
    if (e.key === 'Escape') {
      // Close the dropdown but keep focus in the input, so keyboard users don't lose their place.
      setIsPopoverOpen(false);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isPopoverOpen) {
        setIsPopoverOpen(true);
      }
      const nextIndex = Math.min(popoverHighlightedIndex + 1, filteredOptions.length - 1);
      setPopoverHighlightedKey(nextIndex >= 0 ? getKeyForOption(filteredOptions[nextIndex]) : null);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIndex = popoverHighlightedIndex > 0 ? popoverHighlightedIndex - 1 : popoverHighlightedIndex;
      setPopoverHighlightedKey(nextIndex >= 0 ? getKeyForOption(filteredOptions[nextIndex]) : null);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (popoverHighlightedIndex >= 0 && popoverHighlightedIndex < filteredOptions.length) {
        handleSelect(filteredOptions[popoverHighlightedIndex]);
      } else if (allowFreeText) {
        setIsPopoverOpen(false);
      } else if (filteredOptions.length === 1) {
        handleSelect(filteredOptions[0]);
      }
    }
  };

  const defaultLeftSlot = leftSlot ?? <MagnifyingGlassIcon height="16" width="16" />;
  const showDropdown = isPopoverOpen && !disabled && (filteredOptions.length > 0 || noMatchText !== null);
  const showListbox = showDropdown && filteredOptions.length > 0;

  const renderDropdownRow =
    dropdownRow ??
    ((props: DropdownRowProps<TOption>) => <DefaultComboboxRow optionText={getDisplayTextForOption(props.option)} />);

  return (
    <Popover.Root
      open={disabled ? false : isPopoverOpen}
      onOpenChange={(open) => {
        if (!disabled) setIsPopoverOpen(open);
      }}
    >
      {/* The input itself carries the combobox semantics, so drop the dialog-trigger ARIA that Radix adds. */}
      <Popover.Trigger aria-haspopup={undefined} aria-expanded={undefined} aria-controls={undefined}>
        <Box
          minWidth={minWidth}
          onClick={(e) => {
            // Radix' Trigger is a toggle-like behavior. We want the dropdown to be open when the trigger is activated,
            // so do not let Radix close it.
            if (isPopoverOpen || disabled) e.preventDefault();
          }}
        >
          <TextField.Root
            placeholder={placeholder}
            role="combobox"
            aria-label={ariaLabel}
            aria-autocomplete="list"
            aria-expanded={showListbox}
            aria-controls={showListbox ? listboxId : undefined}
            aria-activedescendant={
              showListbox && popoverHighlightedIndex >= 0 ? getOptionId(popoverHighlightedIndex) : undefined
            }
            value={value}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            autoFocus={autoFocus}
            disabled={disabled}
            onFocus={() => !disabled && setIsPopoverOpen(true)}
            onBlur={() => {
              // Radix only closes a visible dropdown. Options that load later would open a hidden one.
              if (!showDropdown) setIsPopoverOpen(false);
            }}
            onPointerDown={() => !disabled && setIsPopoverOpen(true)}
          >
            {defaultLeftSlot ? <TextField.Slot>{defaultLeftSlot}</TextField.Slot> : null}
            {rightSlot && <TextField.Slot>{rightSlot}</TextField.Slot>}
          </TextField.Root>
        </Box>
      </Popover.Trigger>

      {showDropdown && (
        <Popover.Content
          side="bottom"
          align="start"
          sideOffset={4}
          // This is a listbox popup, not a dialog; the listbox role lives on the options container below.
          role={undefined}
          style={{ minWidth: 'var(--radix-popover-trigger-width)', padding: 0 }}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <ScrollArea scrollbars="vertical" style={{ maxHeight }}>
            {filteredOptions.length === 0 ? (
              <Flex p="3" justify="center">
                <Text size="2" color="gray">
                  {noMatchText}
                </Text>
              </Flex>
            ) : (
              <Flex direction="column" role="listbox" id={listboxId} aria-label={ariaLabel}>
                {filteredOptions.map((option, index) => {
                  const isHighlighted = index === popoverHighlightedIndex;
                  return (
                    <Box
                      key={getKeyForOption(option)}
                      id={getOptionId(index)}
                      role="option"
                      aria-selected={isHighlighted}
                      ref={(el) => {
                        popoverItemRefs.current[index] = el;
                      }}
                      onClick={() => handleSelect(option)}
                      onMouseEnter={() => setPopoverHighlightedKey(getKeyForOption(option))}
                      onPointerDown={(e) => e.preventDefault()}
                      py="2"
                      px="3"
                      style={{
                        cursor: 'pointer',
                        backgroundColor: isHighlighted ? 'var(--gray-3)' : undefined,
                      }}
                    >
                      {renderDropdownRow({ option, isHighlighted, index })}
                    </Box>
                  );
                })}
              </Flex>
            )}
          </ScrollArea>
        </Popover.Content>
      )}
    </Popover.Root>
  );
}
