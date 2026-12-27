import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  saveWithOptionalRole,
  saveWithRole,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import { TRANSITIONAL_REFRESH_MS } from '../identity-memory/identity-memory-format';
import {
  createEvaluationConfiguration,
  createEvaluator,
  deleteEvaluationConfiguration,
  deleteEvaluator,
  getEvaluationConfiguration,
  getEvaluator,
  listEvaluationConfigurations,
  listEvaluators,
  updateEvaluationConfiguration,
  updateEvaluator,
} from './evaluations-api';
import { isChanging } from './evaluations-format';
import type {
  CreateEvaluationConfigurationInput,
  EvaluationConfiguration,
  EvaluationConfigurationSummary,
  Evaluator,
  EvaluatorSummary,
  UpdateEvaluationConfigurationInput,
  UpdateEvaluatorInput,
} from './evaluations-types';

const EVALUATORS_KEY = agentCoreKeys.area('evaluators');
const CONFIGURATIONS_KEY = agentCoreKeys.area('evaluation-configurations');

export const evaluationKeys = {
  evaluator: (id: string) => [...EVALUATORS_KEY, 'details', id] as const,
  configuration: (id: string) => [...CONFIGURATIONS_KEY, 'details', id] as const,
};

/** The built-in evaluators and those of the user. */
export function useEvaluators(): UseQueryResult<EvaluatorSummary[], ApiError> {
  return useQuery<EvaluatorSummary[], ApiError>({
    queryKey: [...EVALUATORS_KEY, 'list'],
    queryFn: listEvaluators,
    // A deleted evaluator stays listed as Deleting for some seconds
    refetchInterval: ({ state }) =>
      (state.data ?? []).some(isChanging) ? TRANSITIONAL_REFRESH_MS : false,
  });
}

export function useEvaluator(id: string): UseQueryResult<Evaluator, ApiError> {
  return useQuery<Evaluator, ApiError>({
    queryKey: evaluationKeys.evaluator(id),
    queryFn: () => getEvaluator(id),
  });
}

export function useCreateEvaluator() {
  return useAgentCoreMutation(createEvaluator, () => [EVALUATORS_KEY]);
}

export function useUpdateEvaluator(id: string) {
  return useAgentCoreMutation(
    (input: UpdateEvaluatorInput) => updateEvaluator(id, input),
    () => [EVALUATORS_KEY],
  );
}

export function useDeleteEvaluator() {
  return useAgentCoreMutation(
    deleteEvaluator,
    () => [EVALUATORS_KEY],
    (id: string) => [evaluationKeys.evaluator(id)],
  );
}

export function useEvaluationConfigurations(): UseQueryResult<
  EvaluationConfigurationSummary[],
  ApiError
> {
  return useQuery<EvaluationConfigurationSummary[], ApiError>({
    queryKey: [...CONFIGURATIONS_KEY, 'list'],
    queryFn: listEvaluationConfigurations,
    refetchInterval: ({ state }) =>
      (state.data ?? []).some(isChanging) ? TRANSITIONAL_REFRESH_MS : false,
  });
}

export function useEvaluationConfiguration(
  id: string,
): UseQueryResult<EvaluationConfiguration, ApiError> {
  return useQuery<EvaluationConfiguration, ApiError>({
    queryKey: evaluationKeys.configuration(id),
    queryFn: () => getEvaluationConfiguration(id),
    refetchInterval: ({ state }) =>
      state.data && isChanging(state.data) ? TRANSITIONAL_REFRESH_MS : false,
  });
}

/** An enabled configuration locks its evaluators, so they are read again too. */
const CONFIGURATION_DEPENDENTS = [CONFIGURATIONS_KEY, EVALUATORS_KEY];

/** A new execution role shows up in the role picker of every AgentCore form. */
export function useCreateEvaluationConfiguration() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateEvaluationConfigurationInput>) =>
      saveWithRole(role, (roleArn) => createEvaluationConfiguration({ ...input, roleArn })),
    () => [...CONFIGURATION_DEPENDENTS, agentCoreKeys.serviceRoles],
  );
}

interface ConfigurationUpdate {
  id: string;
  input: WithOptionalRole<UpdateEvaluationConfigurationInput>;
}

export function useUpdateEvaluationConfiguration() {
  return useAgentCoreMutation(
    ({ id, input: { role, ...input } }: ConfigurationUpdate) =>
      saveWithOptionalRole(role, (roleArn) =>
        updateEvaluationConfiguration(id, { ...input, roleArn }),
      ),
    () => [...CONFIGURATION_DEPENDENTS, agentCoreKeys.serviceRoles],
  );
}

/** A deleted configuration stays listed as Deleting for some seconds. */
export function useDeleteEvaluationConfiguration() {
  return useAgentCoreMutation(deleteEvaluationConfiguration, () => CONFIGURATION_DEPENDENTS);
}
