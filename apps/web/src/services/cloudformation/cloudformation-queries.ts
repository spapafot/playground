import {
  keepPreviousData,
  type QueryKey,
  useMutation,
  type UseMutationResult,
  useQuery,
  useQueryClient,
  type UseQueryResult,
} from '@tanstack/react-query';

import { type ApiError, isNotFound } from '../../api/client';
import { queryKeys } from '../../api/queries';
import { cloudformationApi } from './cloudformation-api';
import type {
  ChangeSetDetail,
  ChangeSetSummary,
  CreateChangeSetInput,
  CreatedChangeSet,
  ExistingStackChangeSetInput,
  CreateStackInput,
  DeleteStackInput,
  DriftDetection,
  ExecuteChangeSetInput,
  ResourceDrift,
  StackDetail,
  StackEvents,
  StackExport,
  StackResource,
  StackSummary,
  StoredTemplate,
  Template,
  TemplateStage,
  TemplateSummary,
  TemplateSummarySource,
  UpdateStackInput,
} from './cloudformation-types';
import { isUnfinished } from './change-set/change-set-state';
import { isMoving } from './stack-status';

const POLL_INTERVAL_MS = 2000;
/**
 * TanStack Query keeps what a mutation was called with for minutes. A form can hold the value of
 * a NoEcho parameter, so that goes at once instead.
 */
const FORGET_WITH_PAGE = { gcTime: 0 } as const;

export const cloudformationKeys = {
  all: ['cloudformation'] as const,
  stacks: ['cloudformation', 'stacks'] as const,
  /** Prefix of everything about one stack. */
  stackAndParts: (stackId: string) => ['cloudformation', 'stack', stackId] as const,
  stack: (stackId: string) => ['cloudformation', 'stack', stackId, 'details'] as const,
  policy: (stackId: string) => ['cloudformation', 'stack', stackId, 'policy'] as const,
  part: (stackId: string, part: string, ...rest: string[]) =>
    ['cloudformation', 'stack', stackId, part, ...rest] as const,
  exports: ['cloudformation', 'exports'] as const,
  imports: (exportName: string) => ['cloudformation', 'exports', exportName, 'imports'] as const,
  driftDetection: (id: string) => ['cloudformation', 'drift-detection', id] as const,
};

/** How often to look again: only while something moves, and no longer once it is gone. */
export function pollInterval(statuses: readonly string[], error: unknown): number | false {
  return statuses.some(isMoving) && !isNotFound(error) ? POLL_INTERVAL_MS : false;
}

export function useStacks(): UseQueryResult<StackSummary[], ApiError> {
  return useQuery<StackSummary[], ApiError>({
    queryKey: cloudformationKeys.stacks,
    queryFn: cloudformationApi.listStacks,
    refetchInterval: ({ state }) =>
      pollInterval(state.data?.map(({ status }) => status) ?? [], state.error),
  });
}

/** The stacks that hold a resource of a type. */
export function useStacksWith(resourceType: string): UseQueryResult<StackSummary[], ApiError> {
  return useQuery<StackSummary[], ApiError>({
    queryKey: [...cloudformationKeys.stacks, { resourceType }],
    queryFn: () => cloudformationApi.listStacksWith(resourceType),
    refetchInterval: ({ state }) =>
      pollInterval(state.data?.map(({ status }) => status) ?? [], state.error),
  });
}

export function useStack(stackId: string): UseQueryResult<StackDetail, ApiError> {
  return useQuery<StackDetail, ApiError>({
    queryKey: cloudformationKeys.stack(stackId),
    queryFn: () => cloudformationApi.getStack(stackId),
    refetchInterval: ({ state }) =>
      pollInterval(state.data ? [state.data.status] : [], state.error),
  });
}

type StackState = Pick<StackDetail, 'id' | 'status' | 'updatedTime'>;

/**
 * A part of a stack that its operations change. Its key has the state of the stack, so the part
 * is read once more when an operation ends, after the last look while it ran.
 */
function useMovingPart<Part>(
  stack: StackState,
  part: string,
  readPart: (stackId: string) => Promise<Part>,
): UseQueryResult<Part, ApiError> {
  return useQuery<Part, ApiError>({
    queryKey: cloudformationKeys.part(stack.id, part, stack.status, stack.updatedTime ?? ''),
    queryFn: () => readPart(stack.id),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => pollInterval([stack.status], state.error),
  });
}

export function useStackEvents(stack: StackState): UseQueryResult<StackEvents, ApiError> {
  return useMovingPart(stack, 'events', cloudformationApi.listEvents);
}

export function useStackResources(stack: StackState): UseQueryResult<StackResource[], ApiError> {
  return useMovingPart(stack, 'resources', cloudformationApi.listResources);
}

export function useStackTemplate(
  stack: StackState,
  stage: TemplateStage,
): UseQueryResult<Template, ApiError> {
  return useQuery<Template, ApiError>({
    queryKey: cloudformationKeys.part(
      stack.id,
      'template',
      stage,
      stack.status,
      stack.updatedTime ?? '',
    ),
    queryFn: () => cloudformationApi.getTemplate(stack.id, stage),
    placeholderData: keepPreviousData,
  });
}

export function useStackPolicy(
  stackId: string,
  isEnabled = true,
): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: cloudformationKeys.policy(stackId),
    queryFn: () => cloudformationApi.getStackPolicy(stackId),
    enabled: isEnabled,
  });
}

/** Also "CREATE_PENDING", which a new change set has for a moment. */
function changeSetPollInterval(
  changeSets: readonly ChangeSetSummary[],
  error: unknown,
): number | false {
  const isPending = changeSets.some(
    (changeSet) => isUnfinished(changeSet) || changeSet.executionStatus === 'EXECUTE_IN_PROGRESS',
  );
  return isPending && !isNotFound(error) ? POLL_INTERVAL_MS : false;
}

export function useChangeSets(stack: StackState): UseQueryResult<ChangeSetSummary[], ApiError> {
  return useQuery<ChangeSetSummary[], ApiError>({
    queryKey: cloudformationKeys.part(
      stack.id,
      'change-sets',
      'list',
      stack.status,
      stack.updatedTime ?? '',
    ),
    queryFn: () => cloudformationApi.listChangeSets(stack.id),
    placeholderData: keepPreviousData,
    refetchInterval: ({ state }) => changeSetPollInterval(state.data ?? [], state.error),
  });
}

export function useChangeSet(
  stackId: string,
  changeSetId: string,
): UseQueryResult<ChangeSetDetail, ApiError> {
  return useQuery<ChangeSetDetail, ApiError>({
    queryKey: cloudformationKeys.part(stackId, 'change-sets', 'details', changeSetId),
    queryFn: () => cloudformationApi.getChangeSet(stackId, changeSetId),
    refetchInterval: ({ state }) =>
      changeSetPollInterval(state.data ? [state.data] : [], state.error),
  });
}

export function useChangeSetTemplate(
  stackId: string,
  changeSetId: string,
): UseQueryResult<Template, ApiError> {
  return useQuery<Template, ApiError>({
    queryKey: cloudformationKeys.part(stackId, 'change-sets', 'template', changeSetId),
    queryFn: () => cloudformationApi.getChangeSetTemplate(stackId, changeSetId),
  });
}

export function useExports(): UseQueryResult<StackExport[], ApiError> {
  return useQuery<StackExport[], ApiError>({
    queryKey: cloudformationKeys.exports,
    queryFn: cloudformationApi.listExports,
  });
}

export function useImports(exportName: string): UseQueryResult<string[], ApiError> {
  return useQuery<string[], ApiError>({
    queryKey: cloudformationKeys.imports(exportName),
    queryFn: () => cloudformationApi.listImports(exportName),
  });
}

export function useResourceDrifts(stackId: string): UseQueryResult<ResourceDrift[], ApiError> {
  return useQuery<ResourceDrift[], ApiError>({
    queryKey: cloudformationKeys.part(stackId, 'resource-drifts'),
    queryFn: () => cloudformationApi.listResourceDrifts(stackId),
  });
}

/** Refreshes the queries also after a refusal, as something may have changed elsewhere. */
function useCloudFormationMutation<Variables, Result = void>(
  mutationFn: (variables: Variables) => Promise<Result>,
  changedKeys: readonly QueryKey[],
): UseMutationResult<Result, ApiError, Variables> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Variables>({
    mutationFn,
    onSettled: async () => {
      await Promise.all(changedKeys.map((queryKey) => queryClient.invalidateQueries({ queryKey })));
    },
    ...FORGET_WITH_PAGE,
  });
}

/** The list, the counts of Console Home and everything about the stack. */
function keysOf(stackId: string): readonly QueryKey[] {
  return [
    cloudformationKeys.stacks,
    cloudformationKeys.stackAndParts(stackId),
    cloudformationKeys.exports,
    queryKeys.services,
  ];
}

export function useSummarizeTemplate() {
  return useCloudFormationMutation<TemplateSummarySource, TemplateSummary>(
    cloudformationApi.summarizeTemplate,
    [],
  );
}

export function useStoreTemplate() {
  return useCloudFormationMutation<{ fileName: string; body: string }, StoredTemplate>(
    cloudformationApi.storeTemplate,
    // The first large template makes a bucket
    [queryKeys.buckets, queryKeys.services],
  );
}

export function useCreateStack() {
  return useCloudFormationMutation<CreateStackInput, { id: string }>(
    cloudformationApi.createStack,
    [cloudformationKeys.stacks, cloudformationKeys.exports, queryKeys.services],
  );
}

export function useUpdateStack(stackId: string) {
  return useCloudFormationMutation<UpdateStackInput, { id: string }>(
    (input) => cloudformationApi.updateStack(stackId, input),
    keysOf(stackId),
  );
}

export function useDeleteStack(stackId: string) {
  return useCloudFormationMutation<DeleteStackInput>(
    (input) => cloudformationApi.deleteStack(stackId, input),
    keysOf(stackId),
  );
}

export function useSetTerminationProtection(stackId: string) {
  return useCloudFormationMutation<boolean>(
    (enabled) => cloudformationApi.setTerminationProtection(stackId, enabled),
    keysOf(stackId),
  );
}

export function useCancelUpdate(stackId: string) {
  return useCloudFormationMutation<string>(
    (token) => cloudformationApi.cancelUpdate(stackId, token),
    keysOf(stackId),
  );
}

export function useRollBack(stackId: string) {
  return useCloudFormationMutation<string>(
    (token) => cloudformationApi.rollBack(stackId, token),
    keysOf(stackId),
  );
}

export function useContinueRollback(stackId: string) {
  return useCloudFormationMutation<{ resourcesToSkip: string[]; clientRequestToken: string }>(
    (input) => cloudformationApi.continueRollback(stackId, input),
    keysOf(stackId),
  );
}

export function useCreateChangeSet(stackId: string) {
  return useCloudFormationMutation<ExistingStackChangeSetInput, CreatedChangeSet>(
    (input) => cloudformationApi.createChangeSet(stackId, input),
    // A refusal can mean that the stack was changed elsewhere
    [cloudformationKeys.part(stackId, 'change-sets'), cloudformationKeys.stack(stackId)],
  );
}

export function useCreateStackChangeSet() {
  return useCloudFormationMutation<CreateChangeSetInput & { stackName: string }, CreatedChangeSet>(
    cloudformationApi.createStackChangeSet,
    [
      // The change set makes a stack that waits for it
      cloudformationKeys.all,
      queryKeys.services,
    ],
  );
}

export function useExecuteChangeSet(stackId: string, changeSetId: string) {
  return useCloudFormationMutation<ExecuteChangeSetInput>(
    (input) => cloudformationApi.executeChangeSet(stackId, changeSetId, input),
    keysOf(stackId),
  );
}

export function useDeleteChangeSet(stackId: string, changeSetId: string) {
  return useCloudFormationMutation<void>(
    () => cloudformationApi.deleteChangeSet(stackId, changeSetId),
    // Only the list: its own page would ask for it again and get a 404
    [cloudformationKeys.part(stackId, 'change-sets', 'list')],
  );
}

export function useDetectDrift(stackId: string) {
  return useCloudFormationMutation<void, { id: string }>(
    () => cloudformationApi.detectDrift(stackId),
    [],
  );
}

/** Follows a detection until its result is there. Null before one was started. */
export function useDriftDetection(id: string | null): UseQueryResult<DriftDetection, ApiError> {
  return useQuery<DriftDetection, ApiError>({
    queryKey: cloudformationKeys.driftDetection(id ?? ''),
    queryFn: () => cloudformationApi.getDriftDetection(id ?? ''),
    enabled: id !== null,
    refetchInterval: ({ state }) =>
      pollInterval(state.data ? [state.data.status] : [], state.error),
  });
}
