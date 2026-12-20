import { useQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';

import type { ApiError } from '../../../../api/client';
import { metricsApi } from '../../metrics/metrics-api';
import { metricsQueryKeys } from '../../metrics/metrics-queries';
import type { MetricSummary } from '../../metrics/metrics-types';
import type { JsonObject } from '../json-values';
import {
  readVariables,
  resolveVariableValue,
  variableAddressKey,
  type DashboardVariable,
  type VariableOption,
} from './dashboard-variables';
import { findVariableValues, parseVariableSearch } from './variable-search';

export interface VariableState {
  variable: DashboardVariable;
  options: VariableOption[];
  /** The metric search behind the options is still loading. */
  isLoading: boolean;
  value: string | null;
}

function usesSearch(variable: DashboardVariable): boolean {
  return variable.inputType !== 'input' && variable.values.length === 0 && variable.search !== null;
}

/** The values a select menu or radio buttons offer: the listed ones or the search's results. */
export function variableOptions(
  variable: DashboardVariable,
  metrics: readonly MetricSummary[],
): VariableOption[] {
  if (!usesSearch(variable)) return variable.values;
  const search = parseVariableSearch(variable.search ?? '');
  if (!search || !variable.populateFrom) return [];
  return findVariableValues(search, variable.populateFrom, metrics).map((value) => ({
    value,
    label: null,
  }));
}

/** The account's metrics, fetched only when a variable's values come from a metric search. */
export function useVariableMetrics(isNeeded: boolean) {
  return useQuery<MetricSummary[], ApiError>({
    queryKey: metricsQueryKeys.metrics,
    queryFn: metricsApi.listMetrics,
    enabled: isNeeded,
  });
}

/**
 * The dashboard's variables with their options and current values. The values live in the page
 * address ("var-<id>"), so a copied address opens the dashboard with the same values.
 */
export function useDashboardVariables(otherFields: JsonObject) {
  const variables = useMemo(() => readVariables(otherFields), [otherFields]);
  const metrics = useVariableMetrics(variables.some(usesSearch));
  const [searchParams, setSearchParams] = useSearchParams();
  // The router applies address changes in a transition; holding the chosen values in state as
  // well keeps a radio button or menu in step with the click that changed it
  const [chosenValues, setChosenValues] = useState<ReadonlyMap<string, string>>(new Map());

  const states = useMemo(
    () =>
      variables.map((variable): VariableState => {
        const options = variableOptions(variable, metrics.data ?? []);
        const isLoading = usesSearch(variable) && metrics.isPending;
        const addressValue =
          chosenValues.get(variable.id) ?? searchParams.get(variableAddressKey(variable.id));
        return {
          variable,
          options,
          isLoading,
          value: isLoading ? null : resolveVariableValue(variable, options, addressValue),
        };
      }),
    [variables, metrics.data, metrics.isPending, searchParams, chosenValues],
  );

  const values = useMemo(
    () => new Map(states.map((state) => [state.variable.id, state.value])),
    [states],
  );

  const setValue = useCallback(
    (id: string, value: string) => {
      setChosenValues((previous) => new Map([...previous, [id, value]]));
      setSearchParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          next.set(variableAddressKey(id), value);
          return next;
        },
        { replace: true },
      );
    },
    [setSearchParams],
  );

  return {
    variables,
    states,
    values,
    setValue,
    isLoading: states.some((state) => state.isLoading),
  };
}
