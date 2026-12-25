'use client';

import { createContext, useCallback, useState } from 'react';

type ReportInvalidInput = (inputId: string, isInvalid: boolean) => void;

/** Lets inputs report invalid text. The filter keeps its last valid value, so it must not be submitted meanwhile. */
export const ReportInvalidInputContext = createContext<ReportInvalidInput>(() => {});

/** Tracks which filter inputs are invalid. */
export function useInvalidFilterInputs() {
  const [invalidInputIds, setInvalidInputIds] = useState<ReadonlySet<string>>(() => new Set());

  const reportInvalidInput: ReportInvalidInput = useCallback((inputId, isInvalid) => {
    setInvalidInputIds((previous) => {
      if (previous.has(inputId) === isInvalid) return previous;
      const next = new Set(previous);
      if (isInvalid) next.add(inputId);
      else next.delete(inputId);
      return next;
    });
  }, []);

  return { hasInvalidInputs: invalidInputIds.size > 0, reportInvalidInput };
}
