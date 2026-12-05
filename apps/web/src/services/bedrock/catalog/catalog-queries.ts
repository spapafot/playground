import {
  useMutation,
  useQuery,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys } from '../bedrock-queries';
import type { FoundationModel } from '../bedrock-types';
import { catalogApi } from './catalog-api';
import type {
  ConverseReply,
  ConverseRequest,
  CountTokensRequest,
  TokenCount,
} from './catalog-types';

const FOUNDATION_MODELS_AREA = bedrockKeys.area('foundation-models');

export const catalogKeys = {
  models: [...FOUNDATION_MODELS_AREA, 'list'] as const,
  model: (modelId: string) => [...FOUNDATION_MODELS_AREA, 'model', modelId] as const,
};

/** The model catalog never changes while the emulator runs. */
const CATALOG_STALE_TIME_MS = 5 * 60 * 1000;

export function useFoundationModels(): UseQueryResult<FoundationModel[], ApiError> {
  return useQuery<FoundationModel[], ApiError>({
    queryKey: catalogKeys.models,
    queryFn: catalogApi.listFoundationModels,
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

export function useFoundationModel(modelId: string): UseQueryResult<FoundationModel, ApiError> {
  return useQuery<FoundationModel, ApiError>({
    queryKey: catalogKeys.model(modelId),
    queryFn: () => catalogApi.getFoundationModel(modelId),
    staleTime: CATALOG_STALE_TIME_MS,
  });
}

// Converse and CountTokens change no resource, so unlike useBedrockMutation these refresh
// nothing (not even the dashboard counts)
export function useConverse(): UseMutationResult<ConverseReply, ApiError, ConverseRequest> {
  return useMutation<ConverseReply, ApiError, ConverseRequest>({ mutationFn: catalogApi.converse });
}

export function useCountTokens(): UseMutationResult<TokenCount, ApiError, CountTokensRequest> {
  return useMutation<TokenCount, ApiError, CountTokensRequest>({
    mutationFn: catalogApi.countTokens,
  });
}
