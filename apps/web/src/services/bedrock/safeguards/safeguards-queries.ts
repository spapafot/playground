import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { bedrockKeys, useBedrockMutation } from '../bedrock-queries';
import type { SaveTagsInput } from '../bedrock-types';
import {
  applyGuardrail,
  cancelBuildWorkflow,
  createGuardrail,
  createGuardrailVersion,
  createPolicy,
  createPolicyVersion,
  deleteBuildWorkflow,
  deleteGuardrail,
  deleteGuardrailVersion,
  deletePolicy,
  getBuildResults,
  getBuildWorkflow,
  getGuardrail,
  getGuardrailTags,
  getPolicy,
  getPolicyDefinition,
  getPolicyTags,
  getSourceDocument,
  listBuildWorkflows,
  listGuardrails,
  listGuardrailVersions,
  listPolicies,
  listPolicyVersions,
  setGuardrailTags,
  setPolicyTags,
  startBuildWorkflow,
  updateGuardrail,
  updatePolicy,
  updatePolicyDefinition,
} from './safeguards-api';
import { BUILD_REFRESH_MS, isBuildRunning } from './safeguards-format';
import type {
  ApplyGuardrailInput,
  BuildResults,
  BuildWorkflow,
  CreatePolicyInput,
  Guardrail,
  GuardrailChanges,
  GuardrailInput,
  GuardrailSummary,
  Policy,
  PolicyDefinition,
  PolicyDefinitionInput,
  PolicySummary,
  StartBuildInput,
  UpdatePolicyInput,
} from './safeguards-types';

const GUARDRAILS_AREA = 'guardrails';
const POLICIES_AREA = 'automated-reasoning';

/** Every key sits under ['bedrock', 'guardrails']; one guardrail's under its id. */
export const guardrailKeys = {
  all: bedrockKeys.area(GUARDRAILS_AREA),
  list: [...bedrockKeys.area(GUARDRAILS_AREA), 'list'] as const,
  guardrail: (guardrailId: string) => bedrockKeys.resource(GUARDRAILS_AREA, guardrailId),
  version: (guardrailId: string, version: string) =>
    [...bedrockKeys.resource(GUARDRAILS_AREA, guardrailId), 'version', version] as const,
  versions: (guardrailId: string) =>
    [...bedrockKeys.resource(GUARDRAILS_AREA, guardrailId), 'versions'] as const,
  tags: (guardrailId: string) =>
    [...bedrockKeys.resource(GUARDRAILS_AREA, guardrailId), 'tags'] as const,
};

/** Every key sits under ['bedrock', 'automated-reasoning']; one policy's under its id. */
export const policyKeys = {
  all: bedrockKeys.area(POLICIES_AREA),
  list: [...bedrockKeys.area(POLICIES_AREA), 'list'] as const,
  policy: (policyId: string) => bedrockKeys.resource(POLICIES_AREA, policyId),
  definition: (policyId: string) =>
    [...bedrockKeys.resource(POLICIES_AREA, policyId), 'definition'] as const,
  buildWorkflows: (policyId: string) =>
    [...bedrockKeys.resource(POLICIES_AREA, policyId), 'build-workflows'] as const,
  build: (policyId: string, workflowId: string) =>
    [...bedrockKeys.resource(POLICIES_AREA, policyId), 'build-workflows', workflowId] as const,
  buildResults: (policyId: string, workflowId: string) =>
    [
      ...bedrockKeys.resource(POLICIES_AREA, policyId),
      'build-workflows',
      workflowId,
      'results',
    ] as const,
  versions: (policyId: string) =>
    [...bedrockKeys.resource(POLICIES_AREA, policyId), 'versions'] as const,
  tags: (policyId: string) => [...bedrockKeys.resource(POLICIES_AREA, policyId), 'tags'] as const,
};

export function useGuardrails(): UseQueryResult<GuardrailSummary[], ApiError> {
  return useQuery<GuardrailSummary[], ApiError>({
    queryKey: guardrailKeys.list,
    queryFn: listGuardrails,
  });
}

/** The working draft. */
export function useGuardrail(guardrailId: string): UseQueryResult<Guardrail, ApiError> {
  return useQuery<Guardrail, ApiError>({
    queryKey: guardrailKeys.guardrail(guardrailId),
    queryFn: () => getGuardrail(guardrailId),
  });
}

/** One numbered version; disabled for the working draft, which useGuardrail reads. */
export function useGuardrailVersion(
  guardrailId: string,
  version: string,
  enabled: boolean,
): UseQueryResult<Guardrail, ApiError> {
  return useQuery<Guardrail, ApiError>({
    queryKey: guardrailKeys.version(guardrailId, version),
    queryFn: () => getGuardrail(guardrailId, version),
    enabled,
  });
}

export function useGuardrailVersions(
  guardrailId: string,
): UseQueryResult<GuardrailSummary[], ApiError> {
  return useQuery<GuardrailSummary[], ApiError>({
    queryKey: guardrailKeys.versions(guardrailId),
    queryFn: () => listGuardrailVersions(guardrailId),
  });
}

export function useGuardrailTags(
  guardrailId: string,
): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: guardrailKeys.tags(guardrailId),
    queryFn: () => getGuardrailTags(guardrailId),
  });
}

export function useCreateGuardrail() {
  return useBedrockMutation(
    (input: GuardrailInput) => createGuardrail(input),
    () => [guardrailKeys.all],
  );
}

export function useUpdateGuardrail(guardrailId: string) {
  return useBedrockMutation(
    (input: GuardrailChanges) => updateGuardrail(guardrailId, input),
    () => [guardrailKeys.all],
  );
}

export function useDeleteGuardrail() {
  return useBedrockMutation(
    (guardrailId: string) => deleteGuardrail(guardrailId),
    () => [guardrailKeys.list],
    (guardrailId) => [guardrailKeys.guardrail(guardrailId)],
  );
}

export function useCreateGuardrailVersion(guardrailId: string) {
  return useBedrockMutation(
    (description: string) => createGuardrailVersion(guardrailId, description),
    () => [guardrailKeys.versions(guardrailId)],
  );
}

export function useDeleteGuardrailVersion(guardrailId: string) {
  return useBedrockMutation(
    (version: string) => deleteGuardrailVersion(guardrailId, version),
    () => [guardrailKeys.versions(guardrailId)],
    (version) => [guardrailKeys.version(guardrailId, version)],
  );
}

export function useSetGuardrailTags(guardrailId: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => setGuardrailTags(guardrailId, input),
    () => [guardrailKeys.tags(guardrailId)],
  );
}

/** A test run changes nothing, so it refreshes no query. */
export function useApplyGuardrail(guardrailId: string) {
  return useBedrockMutation(
    (input: ApplyGuardrailInput) => applyGuardrail(guardrailId, input),
    () => [],
  );
}

export function usePolicies(): UseQueryResult<PolicySummary[], ApiError> {
  return useQuery<PolicySummary[], ApiError>({
    queryKey: policyKeys.list,
    queryFn: listPolicies,
  });
}

export function usePolicy(policyId: string): UseQueryResult<Policy, ApiError> {
  return useQuery<Policy, ApiError>({
    queryKey: policyKeys.policy(policyId),
    queryFn: () => getPolicy(policyId),
  });
}

export function usePolicyDefinition(policyId: string): UseQueryResult<PolicyDefinition, ApiError> {
  return useQuery<PolicyDefinition, ApiError>({
    queryKey: policyKeys.definition(policyId),
    queryFn: () => getPolicyDefinition(policyId),
  });
}

/** Refreshes every 2 seconds while a build runs. */
export function useBuildWorkflows(policyId: string): UseQueryResult<BuildWorkflow[], ApiError> {
  return useQuery<BuildWorkflow[], ApiError>({
    queryKey: policyKeys.buildWorkflows(policyId),
    queryFn: () => listBuildWorkflows(policyId),
    refetchInterval: ({ state }) =>
      (state.data ?? []).some((workflow) => isBuildRunning(workflow.status))
        ? BUILD_REFRESH_MS
        : false,
  });
}

/** Refreshes every 2 seconds while the build runs. */
export function useBuildWorkflow(
  policyId: string,
  workflowId: string,
): UseQueryResult<BuildWorkflow, ApiError> {
  return useQuery<BuildWorkflow, ApiError>({
    queryKey: policyKeys.build(policyId, workflowId),
    queryFn: () => getBuildWorkflow(policyId, workflowId),
    refetchInterval: ({ state }) =>
      state.data && isBuildRunning(state.data.status) ? BUILD_REFRESH_MS : false,
  });
}

/** Only a completed build has results. */
export function useBuildResults(
  policyId: string,
  workflowId: string,
  isCompleted: boolean,
): UseQueryResult<BuildResults, ApiError> {
  return useQuery<BuildResults, ApiError>({
    queryKey: policyKeys.buildResults(policyId, workflowId),
    queryFn: () => getBuildResults(policyId, workflowId),
    enabled: isCompleted,
  });
}

/** Reads a document in order to save it, so it refreshes no query. */
export function useReadSourceDocument(policyId: string, workflowId: string) {
  return useBedrockMutation(
    (assetId: string) => getSourceDocument(policyId, workflowId, assetId),
    () => [],
  );
}

export function useDeleteBuildWorkflow(policyId: string) {
  return useBedrockMutation(
    (build: Pick<BuildWorkflow, 'id' | 'updatedAt'>) => deleteBuildWorkflow(policyId, build),
    () => [policyKeys.buildWorkflows(policyId)],
    (build) => [policyKeys.build(policyId, build.id)],
  );
}

/** Disabled until a policy is chosen (the guardrail wizard's version picker). */
export function usePolicyVersions(
  policyId: string,
  enabled = true,
): UseQueryResult<Policy[], ApiError> {
  return useQuery<Policy[], ApiError>({
    queryKey: policyKeys.versions(policyId),
    queryFn: () => listPolicyVersions(policyId),
    enabled: enabled && policyId !== '',
  });
}

export function usePolicyTags(policyId: string): UseQueryResult<Record<string, string>, ApiError> {
  return useQuery<Record<string, string>, ApiError>({
    queryKey: policyKeys.tags(policyId),
    queryFn: () => getPolicyTags(policyId),
  });
}

export function useCreatePolicy() {
  return useBedrockMutation(
    (input: CreatePolicyInput) => createPolicy(input),
    () => [policyKeys.list],
  );
}

export function useUpdatePolicy(policyId: string) {
  return useBedrockMutation(
    (input: UpdatePolicyInput) => updatePolicy(policyId, input),
    () => [policyKeys.all],
  );
}

export function useUpdatePolicyDefinition(policyId: string) {
  return useBedrockMutation(
    (edit: { definition: PolicyDefinitionInput; loaded: PolicyDefinition }) =>
      updatePolicyDefinition(policyId, edit),
    () => [policyKeys.policy(policyId), policyKeys.list],
  );
}

export function useDeletePolicy() {
  return useBedrockMutation(
    (policyId: string) => deletePolicy(policyId),
    () => [policyKeys.list],
    (policyId) => [policyKeys.policy(policyId)],
  );
}

export function useStartBuildWorkflow() {
  return useBedrockMutation(
    ({ policyId, build }: { policyId: string; build: StartBuildInput }) =>
      startBuildWorkflow(policyId, build),
    ({ policyId }) => [policyKeys.buildWorkflows(policyId)],
  );
}

export function useCancelBuildWorkflow(policyId: string) {
  return useBedrockMutation(
    (workflowId: string) => cancelBuildWorkflow(policyId, workflowId),
    () => [policyKeys.buildWorkflows(policyId)],
  );
}

export function useCreatePolicyVersion(policyId: string) {
  return useBedrockMutation(
    (definitionHash: string) => createPolicyVersion(policyId, definitionHash),
    () => [policyKeys.versions(policyId), policyKeys.policy(policyId)],
  );
}

export function useSetPolicyTags(policyId: string) {
  return useBedrockMutation(
    (input: SaveTagsInput) => setPolicyTags(policyId, input),
    () => [policyKeys.tags(policyId)],
  );
}
