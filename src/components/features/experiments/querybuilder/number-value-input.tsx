'use client';

import { useContext, useEffect, useId, useState } from 'react';
import { Box, Text, TextField } from '@radix-ui/themes';
import { ReportInvalidInputContext } from '@/components/features/experiments/querybuilder/invalid-filter-inputs';

export interface NumberValueInputProps {
  value: string;
  onChange: (value: string) => void;
  onBlur: () => void;
  isInvalid: boolean;
  errorText: string;
  /** Accessible name for the input, which has no visible label. */
  'aria-label': string;
  'aria-describedby'?: string;
}

/** A text input for a numeric filter value. Shows errorText once the user leaves it invalid. */
export function NumberValueInput({
  value,
  onChange,
  onBlur,
  isInvalid,
  errorText,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: NumberValueInputProps) {
  const inputId = useId();
  const errorId = `${inputId}-error`;
  const reportInvalidInput = useContext(ReportInvalidInputContext);
  const [wasLeftInvalid, setWasLeftInvalid] = useState(false);
  const highlightInvalid = isInvalid && wasLeftInvalid;

  useEffect(() => {
    if (!isInvalid) return undefined;
    reportInvalidInput(inputId, true);
    return () => reportInvalidInput(inputId, false);
  }, [inputId, isInvalid, reportInvalidInput]);

  return (
    <Box width="20ch">
      <TextField.Root
        type="text"
        inputMode="decimal"
        aria-label={ariaLabel}
        aria-invalid={highlightInvalid}
        aria-describedby={[ariaDescribedBy, highlightInvalid && errorId].filter(Boolean).join(' ') || undefined}
        color={highlightInvalid ? 'red' : undefined}
        variant={highlightInvalid ? 'soft' : 'surface'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          if (isInvalid) setWasLeftInvalid(true);
          onBlur();
        }}
      />
      {/* Always rendered, so that screen readers announce changes. */}
      <Text as="div" id={errorId} role="status" size="1" color="red">
        {highlightInvalid ? errorText : null}
      </Text>
    </Box>
  );
}
