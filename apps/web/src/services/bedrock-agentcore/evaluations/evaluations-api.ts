import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import type {
  CreateEvaluationConfigurationInput,
  CreateEvaluatorInput,
  EvaluationConfiguration,
  EvaluationConfigurationSummary,
  Evaluator,
  EvaluatorSummary,
  UpdateEvaluationConfigurationInput,
  UpdateEvaluatorInput,
} from './evaluations-types';

/** The API paths of this area, also used by the page tests. */
export const evaluationApiPaths = {
  evaluators: `${AGENTCORE_API_PATH}/evaluators`,
  evaluator: (id: string) => `${AGENTCORE_API_PATH}/evaluators/${encodeURIComponent(id)}`,
  configurations: `${AGENTCORE_API_PATH}/evaluation-configurations`,
  configuration: (id: string) =>
    `${AGENTCORE_API_PATH}/evaluation-configurations/${encodeURIComponent(id)}`,
};

interface EvaluatorAnswer {
  evaluator: Evaluator;
}

interface ConfigurationAnswer {
  evaluationConfiguration: EvaluationConfiguration;
}

export async function listEvaluators(): Promise<EvaluatorSummary[]> {
  return (await request<{ evaluators: EvaluatorSummary[] }>(evaluationApiPaths.evaluators))
    .evaluators;
}

export async function getEvaluator(id: string): Promise<Evaluator> {
  return (await request<EvaluatorAnswer>(evaluationApiPaths.evaluator(id))).evaluator;
}

export async function createEvaluator(input: CreateEvaluatorInput): Promise<Evaluator> {
  const options = { method: 'POST', body: input } as const;
  return (await request<EvaluatorAnswer>(evaluationApiPaths.evaluators, options)).evaluator;
}

export async function updateEvaluator(id: string, input: UpdateEvaluatorInput): Promise<Evaluator> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<EvaluatorAnswer>(evaluationApiPaths.evaluator(id), options)).evaluator;
}

export function deleteEvaluator(id: string): Promise<void> {
  return request<void>(evaluationApiPaths.evaluator(id), { method: 'DELETE' });
}

export async function listEvaluationConfigurations(): Promise<EvaluationConfigurationSummary[]> {
  return (
    await request<{ evaluationConfigurations: EvaluationConfigurationSummary[] }>(
      evaluationApiPaths.configurations,
    )
  ).evaluationConfigurations;
}

export async function getEvaluationConfiguration(id: string): Promise<EvaluationConfiguration> {
  return (await request<ConfigurationAnswer>(evaluationApiPaths.configuration(id)))
    .evaluationConfiguration;
}

export async function createEvaluationConfiguration(
  input: CreateEvaluationConfigurationInput,
): Promise<EvaluationConfiguration> {
  const options = { method: 'POST', body: input } as const;
  return (await request<ConfigurationAnswer>(evaluationApiPaths.configurations, options))
    .evaluationConfiguration;
}

export async function updateEvaluationConfiguration(
  id: string,
  input: UpdateEvaluationConfigurationInput,
): Promise<EvaluationConfiguration> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<ConfigurationAnswer>(evaluationApiPaths.configuration(id), options))
    .evaluationConfiguration;
}

export function deleteEvaluationConfiguration(id: string): Promise<void> {
  return request<void>(evaluationApiPaths.configuration(id), { method: 'DELETE' });
}
