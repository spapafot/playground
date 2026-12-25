import { useMutation, useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import { flowApi } from './flow-api';
import type {
  CreateFlowAliasInput,
  CreateFlowInput,
  Flow,
  FlowAlias,
  FlowRun,
  FlowSummary,
  FlowVersion,
  FlowVersionSummary,
  UpdateFlowAliasInput,
  UpdateFlowInput,
} from './flow-types';

const AREA = 'flows';
/** A prepare takes about a second. */
const PREPARING_REFRESH_MS = 1000;

export const flowKeys = {
  all: bedrockKeys.area(AREA),
  list: [...bedrockKeys.area(AREA), 'list'] as const,
  flow: (flowId: string) => bedrockKeys.resource(AREA, flowId),
  draft: (flowId: string) => [...bedrockKeys.resource(AREA, flowId), 'draft'] as const,
  versions: (flowId: string) => [...bedrockKeys.resource(AREA, flowId), 'versions'] as const,
  version: (flowId: string, version: string) =>
    [...bedrockKeys.resource(AREA, flowId), 'versions', version] as const,
  aliases: (flowId: string) => [...bedrockKeys.resource(AREA, flowId), 'aliases'] as const,
  tags: (flowId: string) => [...bedrockKeys.resource(AREA, flowId), 'tags'] as const,
};

function refreshWhilePreparing(flows: readonly FlowSummary[]): number | false {
  return flows.some(({ status }) => status === 'Preparing') ? PREPARING_REFRESH_MS : false;
}

export function useFlows(): UseQueryResult<FlowSummary[], ApiError> {
  return useQuery<FlowSummary[], ApiError>({
    queryKey: flowKeys.list,
    queryFn: flowApi.list,
    refetchInterval: ({ state }) => refreshWhilePreparing(state.data ?? []),
  });
}

export function useFlow(flowId: string): UseQueryResult<Flow, ApiError> {
  return useQuery<Flow, ApiError>({
    queryKey: flowKeys.draft(flowId),
    queryFn: () => flowApi.get(flowId),
    refetchInterval: ({ state }) => refreshWhilePreparing(state.data ? [state.data] : []),
  });
}

export function useFlowVersions(flowId: string): UseQueryResult<FlowVersionSummary[], ApiError> {
  return useQuery<FlowVersionSummary[], ApiError>({
    queryKey: flowKeys.versions(flowId),
    queryFn: () => flowApi.listVersions(flowId),
  });
}

export function useFlowVersion(
  flowId: string,
  version: string,
): UseQueryResult<FlowVersion, ApiError> {
  return useQuery<FlowVersion, ApiError>({
    queryKey: flowKeys.version(flowId, version),
    queryFn: () => flowApi.getVersion(flowId, version),
  });
}

export function useFlowAliases(flowId: string): UseQueryResult<FlowAlias[], ApiError> {
  return useQuery<FlowAlias[], ApiError>({
    queryKey: flowKeys.aliases(flowId),
    queryFn: () => flowApi.listAliases(flowId),
  });
}

export function useFlowTags(flowId: string): UseQueryResult<Tags, ApiError> {
  return useQuery<Tags, ApiError>({
    queryKey: flowKeys.tags(flowId),
    queryFn: () => flowApi.getTags(flowId),
  });
}

export function useCreateFlow() {
  return useBedrockMutation(
    (input: CreateFlowInput) => flowApi.create(input),
    () => [flowKeys.list],
  );
}

export function useDuplicateFlow(flowId: string) {
  return useBedrockMutation(
    (name: string) => flowApi.duplicate(flowId, name),
    () => [flowKeys.list],
  );
}

export function useUpdateFlow(flowId: string) {
  return useBedrockMutation(
    (input: UpdateFlowInput) => flowApi.update(flowId, input),
    () => [flowKeys.list, flowKeys.draft(flowId)],
  );
}

/** A test run changes nothing that a page shows. */
export function useRunFlow(flowId: string) {
  return useMutation<FlowRun, ApiError, unknown>({
    mutationFn: (input) => flowApi.run(flowId, input),
  });
}

export function useDeleteFlow() {
  return useBedrockMutation(
    (flowId: string) => flowApi.delete(flowId),
    () => [flowKeys.all],
    (flowId) => [flowKeys.flow(flowId)],
  );
}

export function usePublishFlowVersion(flowId: string) {
  return useBedrockMutation(
    () => flowApi.publishVersion(flowId),
    () => [flowKeys.versions(flowId)],
  );
}

export function useDeleteFlowVersion(flowId: string) {
  return useBedrockMutation(
    (version: string) => flowApi.deleteVersion(flowId, version),
    () => [flowKeys.versions(flowId)],
    (version) => [flowKeys.version(flowId, version)],
  );
}

/** A save of an alias can publish a version. */
export function useCreateFlowAlias(flowId: string) {
  return useBedrockMutation(
    (input: CreateFlowAliasInput) => flowApi.createAlias(flowId, input),
    () => [flowKeys.aliases(flowId), flowKeys.versions(flowId)],
  );
}

export function useUpdateFlowAlias(flowId: string, aliasId: string) {
  return useBedrockMutation(
    (input: UpdateFlowAliasInput) => flowApi.updateAlias(flowId, aliasId, input),
    () => [flowKeys.aliases(flowId), flowKeys.versions(flowId)],
  );
}

export function useDeleteFlowAlias(flowId: string) {
  return useBedrockMutation(
    (aliasId: string) => flowApi.deleteAlias(flowId, aliasId),
    () => [flowKeys.aliases(flowId)],
  );
}

export function useSetFlowTags(flowId: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => flowApi.setTags(flowId, input),
    () => [flowKeys.tags(flowId)],
  );
}
