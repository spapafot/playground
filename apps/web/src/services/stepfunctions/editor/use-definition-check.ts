import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';

import type { ApiError } from '../../../api/client';
import { stepFunctionsApi } from '../stepfunctions-api';
import type { DefinitionValidation, StateMachineType } from '../stepfunctions-types';

const TYPING_PAUSE_MS = 400;

/** The value once it stayed the same for a moment. */
export function useSettledValue<Value>(value: Value, pauseMs = TYPING_PAUSE_MS): Value {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), pauseMs);
    return () => clearTimeout(timer);
  }, [value, pauseMs]);
  return settled;
}

export interface DefinitionCheck {
  /** The findings of the last text that was checked. */
  validation: DefinitionValidation | undefined;
  /** Whether `validation` is about the text that the editor shows now. */
  isCurrent: boolean;
  error: ApiError | null;
}

/** Asks Step Functions about the definition while the user types it. */
export function useDefinitionCheck(definition: string, type: StateMachineType): DefinitionCheck {
  const settled = useSettledValue(definition);
  const { data, error, isPlaceholderData } = useQuery<DefinitionValidation, ApiError>({
    queryKey: ['stepfunctions', 'definition-check', type, settled],
    queryFn: ({ signal }) => stepFunctionsApi.checkDefinition(settled, type, signal),
    // The answer depends on nothing but the text, and each text would stay in the memory
    staleTime: Infinity,
    gcTime: 0,
    placeholderData: keepPreviousData,
  });
  return {
    validation: data,
    isCurrent: data !== undefined && !isPlaceholderData && settled === definition,
    error,
  };
}
