import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { lambdaQueryKeys } from '../lambda-queries';
import type { ExecutionRoleInput } from '../lambda-types';
import { useDeleteMutation } from '../use-delete-mutation';

export type WebAuthType = 'ApplicationManaged' | 'IamAuth';
export type AutoDeploymentMode = 'Disabled' | 'LatestRevision';

export interface WebFunctionSummary {
  name: string;
  arn: string;
  state: string;
  stateReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RevisionWeight {
  revisionId: string;
  weight: number;
}

export interface WebRevisionSummary {
  revisionId: string;
  description: string | null;
  state: string;
  stateReason: string | null;
  createdAt: string | null;
}

export interface WebRevisionDetail extends WebRevisionSummary {
  s3Bucket: string | null;
  s3Key: string | null;
  runtime: string | null;
  executionRoleArn: string | null;
  timeoutSeconds: number | null;
  maxConcurrencyPerEnvironment: number | null;
  environment: Record<string, string>;
  networkConnectorArn: string | null;
  logGroup: string | null;
}

export interface WebEndpointSummary {
  name: string;
  description: string | null;
  url: string | null;
  endpointType: string;
  authType: WebAuthType;
  autoDeploymentMode: AutoDeploymentMode;
  revisionWeights: RevisionWeight[];
  state: string;
  stateReason: string | null;
}

export interface WebEndpointDetail extends WebEndpointSummary {
  rateLimit: number | null;
  maxEnvironments: number | null;
}

export interface WebFunctionDetail extends WebFunctionSummary {
  revisions: WebRevisionSummary[];
  endpoints: WebEndpointSummary[];
}

export interface WebAccountSettings {
  functionCount: number;
  maxRevisionsPerFunction: number | null;
  maxEndpointsPerFunction: number | null;
  maxTotalRateLimit: number | null;
}

export interface RevisionSettings {
  description?: string;
  s3Bucket: string;
  s3Key: string;
  runtime: string;
  timeoutSeconds?: number;
  environment: Record<string, string>;
  networkConnectorArn?: string;
}

export interface CreateWebFunctionInput extends RevisionSettings {
  functionName: string;
  executionRole: ExecutionRoleInput;
  endpoint: { name: string; authType: WebAuthType; autoDeploymentMode: AutoDeploymentMode } | null;
  tags: Record<string, string>;
}

export interface CreateRevisionInput extends RevisionSettings {
  executionRoleArn: string;
  /** The latest revision when the form opened, null for a function without one. */
  loaded: { latestRevisionId: string | null };
}

export interface PutWebPolicyInput {
  policy: string;
  /** The policy that the editor opened with, null for none. */
  loaded: string | null;
}

export interface EndpointSettings {
  description?: string;
  authType: WebAuthType;
  autoDeploymentMode: AutoDeploymentMode;
  revisionWeights?: RevisionWeight[];
  /** Left out, an update keeps the limit; null removes it. */
  rateLimit?: number | null;
  maxEnvironments?: number | null;
}

/** Only the settings that change. */
export interface EndpointChanges extends Partial<EndpointSettings> {
  /** With new weights: the stored ones, which the API refuses to replace by others. */
  loaded?: Pick<WebEndpointDetail, 'revisionWeights'>;
}

export interface CreateEndpointInput extends EndpointSettings {
  name: string;
}

const WEB_FUNCTIONS_PATH = '/lambda/web-functions';
const WEB_KEY = [...lambdaQueryKeys.all, 'web-functions'];
const PENDING_REFETCH_MS = 2000;
const TRANSITIONAL_STATES = new Set(['Pending', 'Deleting']);

export const webKeys = {
  all: WEB_KEY,
  settings: [...lambdaQueryKeys.all, 'web-account-settings'],
  detail: (name: string) => [...WEB_KEY, name],
  revision: (name: string, revisionId: string) => [...WEB_KEY, name, 'revisions', revisionId],
  endpoint: (name: string, endpoint: string) => [...WEB_KEY, name, 'endpoints', endpoint],
  policy: (name: string) => [...WEB_KEY, name, 'policy'],
};

export function webFunctionApiPath(name: string, suffix = ''): string {
  return `${WEB_FUNCTIONS_PATH}/${encodeURIComponent(name)}${suffix}`;
}

function isSettling(webFunction: WebFunctionDetail | undefined): boolean {
  if (!webFunction) return false;
  return [webFunction, ...webFunction.revisions, ...webFunction.endpoints].some((item) =>
    TRANSITIONAL_STATES.has(item.state),
  );
}

export function useWebFunctions(): UseQueryResult<WebFunctionSummary[], ApiError> {
  return useQuery<WebFunctionSummary[], ApiError>({
    queryKey: WEB_KEY,
    queryFn: async () =>
      (await request<{ webFunctions: WebFunctionSummary[] }>(WEB_FUNCTIONS_PATH)).webFunctions,
    refetchInterval: ({ state }) =>
      state.data?.some((item) => TRANSITIONAL_STATES.has(item.state)) ? PENDING_REFETCH_MS : false,
  });
}

export function useWebAccountSettings(): UseQueryResult<WebAccountSettings, ApiError> {
  return useQuery<WebAccountSettings, ApiError>({
    queryKey: webKeys.settings,
    queryFn: async () =>
      (await request<{ settings: WebAccountSettings }>('/lambda/web-account-settings')).settings,
  });
}

/** Refreshes while the function, a revision or an endpoint is still settling. */
export function useWebFunction(name: string): UseQueryResult<WebFunctionDetail, ApiError> {
  return useQuery<WebFunctionDetail, ApiError>({
    queryKey: webKeys.detail(name),
    queryFn: async () =>
      (await request<{ webFunction: WebFunctionDetail }>(webFunctionApiPath(name))).webFunction,
    refetchInterval: ({ state }) => (isSettling(state.data) ? PENDING_REFETCH_MS : false),
  });
}

export function useWebRevision(
  name: string,
  revisionId: string,
): UseQueryResult<WebRevisionDetail, ApiError> {
  return useQuery<WebRevisionDetail, ApiError>({
    queryKey: webKeys.revision(name, revisionId),
    queryFn: async () =>
      (
        await request<{ revision: WebRevisionDetail }>(
          webFunctionApiPath(name, `/revisions/${encodeURIComponent(revisionId)}`),
        )
      ).revision,
  });
}

export function useWebEndpoint(
  name: string,
  endpoint: string,
): UseQueryResult<WebEndpointDetail, ApiError> {
  return useQuery<WebEndpointDetail, ApiError>({
    queryKey: webKeys.endpoint(name, endpoint),
    queryFn: async () =>
      (
        await request<{ endpoint: WebEndpointDetail }>(
          webFunctionApiPath(name, `/endpoints/${encodeURIComponent(endpoint)}`),
        )
      ).endpoint,
  });
}

export function useWebPolicy(name: string): UseQueryResult<string | null, ApiError> {
  return useQuery<string | null, ApiError>({
    queryKey: webKeys.policy(name),
    queryFn: async () =>
      (await request<{ policy: string | null }>(webFunctionApiPath(name, '/policy'))).policy,
  });
}

function useWebMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: WEB_KEY }),
        queryClient.invalidateQueries({ queryKey: webKeys.settings }),
      ]),
  });
}

export function useCreateWebFunction() {
  return useWebMutation((input: CreateWebFunctionInput) =>
    request<unknown>(WEB_FUNCTIONS_PATH, { method: 'POST', body: input }),
  );
}

export function useDeleteWebFunction() {
  return useDeleteMutation<string>({
    mutationFn: (name) => request<void>(webFunctionApiPath(name), { method: 'DELETE' }),
    detailKey: webKeys.detail,
    refreshes: [WEB_KEY, webKeys.settings],
  });
}

export function useCreateWebRevision(name: string) {
  return useWebMutation((input: CreateRevisionInput) =>
    request<unknown>(webFunctionApiPath(name, '/revisions'), { method: 'POST', body: input }),
  );
}

export function useDeleteWebRevision(name: string) {
  return useWebMutation((revisionId: string) =>
    request<void>(webFunctionApiPath(name, `/revisions/${encodeURIComponent(revisionId)}`), {
      method: 'DELETE',
    }),
  );
}

export function useCreateWebEndpoint(name: string) {
  return useWebMutation((input: CreateEndpointInput) =>
    request<unknown>(webFunctionApiPath(name, '/endpoints'), { method: 'POST', body: input }),
  );
}

export function useUpdateWebEndpoint(name: string, endpoint: string) {
  return useWebMutation((settings: EndpointChanges) =>
    request<void>(webFunctionApiPath(name, `/endpoints/${encodeURIComponent(endpoint)}`), {
      method: 'PUT',
      body: settings,
    }),
  );
}

export function useDeleteWebEndpoint(name: string) {
  return useWebMutation((endpoint: string) =>
    request<void>(webFunctionApiPath(name, `/endpoints/${encodeURIComponent(endpoint)}`), {
      method: 'DELETE',
    }),
  );
}

export function usePutWebPolicy(name: string) {
  return useWebMutation((input: PutWebPolicyInput) =>
    request<void>(webFunctionApiPath(name, '/policy'), { method: 'PUT', body: input }),
  );
}

export function useDeleteWebPolicy(name: string) {
  return useWebMutation(() =>
    request<void>(webFunctionApiPath(name, '/policy'), { method: 'DELETE' }),
  );
}
