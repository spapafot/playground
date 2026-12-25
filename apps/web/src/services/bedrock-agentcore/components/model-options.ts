import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import { type ApiError, request } from '../../../api/client';
import { agentCoreKeys } from '../agentcore-queries';

export interface ModelOptions {
  /** The foundation models that answer with text. */
  models: { modelId: string; modelName: string; providerName: string }[];
  /** The cross-Region profiles of AWS, which take the place of a model ID. */
  profiles: { id: string; name: string }[];
}

async function listModelOptions(): Promise<ModelOptions> {
  const [{ models }, { inferenceProfiles }] = await Promise.all([
    request<{ models: (ModelOptions['models'][number] & { outputModalities: string[] })[] }>(
      '/bedrock/foundation-models',
    ),
    request<{ inferenceProfiles: ModelOptions['profiles'] }>(
      '/bedrock/inference-profiles?type=SYSTEM_DEFINED',
    ),
  ]);
  return {
    models: models.filter(({ outputModalities }) => outputModalities.includes('TEXT')),
    profiles: inferenceProfiles,
  };
}

/** The lookups of the Bedrock service, kept under AgentCore's own keys. */
export function useModelOptions(): UseQueryResult<ModelOptions, ApiError> {
  return useQuery<ModelOptions, ApiError>({
    queryKey: agentCoreKeys.models,
    queryFn: listModelOptions,
  });
}
