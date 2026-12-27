import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import { promptApi } from './prompt-api';
import type { CreatePromptInput, Prompt, PromptSummary, UpdatePromptInput } from './prompt-types';

const AREA = 'prompt-management';

export const promptKeys = {
  all: bedrockKeys.area(AREA),
  list: [...bedrockKeys.area(AREA), 'list'] as const,
  prompt: (promptId: string) => bedrockKeys.resource(AREA, promptId),
  draft: (promptId: string) => [...bedrockKeys.resource(AREA, promptId), 'draft'] as const,
  versions: (promptId: string) => [...bedrockKeys.resource(AREA, promptId), 'versions'] as const,
  version: (promptId: string, version: string) =>
    [...bedrockKeys.resource(AREA, promptId), 'versions', version] as const,
  tags: (promptId: string) => [...bedrockKeys.resource(AREA, promptId), 'tags'] as const,
};

export function usePrompts(): UseQueryResult<PromptSummary[], ApiError> {
  return useQuery<PromptSummary[], ApiError>({
    queryKey: promptKeys.list,
    queryFn: promptApi.list,
  });
}

export function usePrompt(promptId: string): UseQueryResult<Prompt, ApiError> {
  return useQuery<Prompt, ApiError>({
    queryKey: promptKeys.draft(promptId),
    queryFn: () => promptApi.get(promptId),
  });
}

export function usePromptVersions(
  promptId: string,
  isEnabled = true,
): UseQueryResult<PromptSummary[], ApiError> {
  return useQuery<PromptSummary[], ApiError>({
    queryKey: promptKeys.versions(promptId),
    queryFn: () => promptApi.listVersions(promptId),
    enabled: isEnabled,
  });
}

export function usePromptVersion(
  promptId: string,
  version: string,
): UseQueryResult<Prompt, ApiError> {
  return useQuery<Prompt, ApiError>({
    queryKey: promptKeys.version(promptId, version),
    queryFn: () => promptApi.getVersion(promptId, version),
  });
}

export function usePromptTags(promptId: string): UseQueryResult<Tags, ApiError> {
  return useQuery<Tags, ApiError>({
    queryKey: promptKeys.tags(promptId),
    queryFn: () => promptApi.getTags(promptId),
  });
}

export function useCreatePrompt() {
  return useBedrockMutation(
    (input: CreatePromptInput) => promptApi.create(input),
    () => [promptKeys.list],
  );
}

export function useUpdatePrompt(promptId: string) {
  return useBedrockMutation(
    (input: UpdatePromptInput) => promptApi.update(promptId, input),
    () => [promptKeys.list, promptKeys.draft(promptId)],
  );
}

export function useDeletePrompt() {
  return useBedrockMutation(
    (promptId: string) => promptApi.delete(promptId),
    () => [promptKeys.all],
    (promptId) => [promptKeys.prompt(promptId)],
  );
}

export function useCreatePromptVersion(promptId: string) {
  return useBedrockMutation(
    (description: string) => promptApi.createVersion(promptId, description),
    () => [promptKeys.versions(promptId)],
  );
}

export function useDeletePromptVersion(promptId: string) {
  return useBedrockMutation(
    (version: string) => promptApi.deleteVersion(promptId, version),
    () => [promptKeys.versions(promptId)],
    (version) => [promptKeys.version(promptId, version)],
  );
}

export function useSetPromptTags(promptId: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => promptApi.setTags(promptId, input),
    () => [promptKeys.tags(promptId)],
  );
}
