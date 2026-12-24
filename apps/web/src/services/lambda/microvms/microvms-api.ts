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

export interface MicrovmImageSummary {
  name: string;
  arn: string;
  state: string;
  latestActiveVersion: string | null;
  latestFailedVersion: string | null;
  createdAt: string | null;
}

export interface MicrovmImageVersion {
  version: string;
  state: string;
  status: string;
  stateReason: string | null;
  description: string | null;
  baseImageArn: string | null;
  baseImageVersion: string | null;
  buildRoleArn: string | null;
  codeUri: string | null;
  networkConnectorArn: string | null;
  architectures: string[];
  minimumMemoryInMiB: number | null;
  allOsCapabilities: boolean;
  kmsKeyArn: string | null;
  environment: Record<string, string>;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface MicrovmImageDetail extends MicrovmImageSummary {
  updatedAt: string | null;
  versions: MicrovmImageVersion[];
}

export interface MicrovmImageBuild {
  buildId: string;
  state: string;
  stateReason: string | null;
  architecture: string | null;
  chipset: string | null;
  chipsetGeneration: string | null;
  createdAt: string | null;
}

export interface MicrovmImageVersionDetail extends MicrovmImageVersion {
  builds: MicrovmImageBuild[];
}

export interface BaseImage {
  name: string;
  arn: string;
  versions: { version: string; status: string; architectures: string[] }[];
}

export interface IdlePolicySettings {
  maxIdleDurationSeconds: number;
  suspendedDurationSeconds: number;
  autoResumeEnabled: boolean;
}

export interface MicrovmSummary {
  id: string;
  state: string;
  imageArn: string | null;
  imageName: string | null;
  imageVersion: string | null;
  startedAt: string | null;
  terminatedAt: string | null;
}

export interface MicrovmDetail extends MicrovmSummary {
  url: string | null;
  stateReason: string | null;
  executionRoleArn: string | null;
  maximumDurationInSeconds: number | null;
  idlePolicy: IdlePolicySettings | null;
  ingressNetworkConnectors: string[];
  networkConnectorArn: string | null;
}

export interface ImageSettings {
  description?: string;
  baseImageArn: string;
  baseImageVersion?: string;
  codeUri: string;
  environment: Record<string, string>;
  networkConnectorArn?: string;
  minimumMemoryInMiB?: number;
  allOsCapabilities: boolean;
  kmsKeyArn?: string;
}

export interface CreateImageInput extends ImageSettings {
  name: string;
  buildRole: ExecutionRoleInput;
  tags: Record<string, string>;
}

export interface UpdateImageInput extends ImageSettings {
  buildRoleArn: string;
  /** The latest version when the form opened, whose settings it started from. */
  loaded: { latestVersion: string };
}

export interface RunMicrovmInput {
  imageName: string;
  imageVersion?: string;
  executionRoleArn?: string;
  maximumDurationInSeconds?: number;
  idlePolicy?: IdlePolicySettings;
  shellAccess: boolean;
  networkConnectorArn?: string;
}

export type MicrovmAction = 'suspend' | 'resume' | 'terminate';
export type TokenHeaders = Record<string, string>;

const IMAGES_PATH = '/lambda/microvm-images';
const MICROVMS_PATH = '/lambda/microvms';
const IMAGES_KEY = [...lambdaQueryKeys.all, 'microvm-images'];
const MICROVMS_KEY = [...lambdaQueryKeys.all, 'microvms'];
const SETTLING_REFETCH_MS = 2000;
const SETTLING_STATES = new Set([
  'CREATING',
  'UPDATING',
  'DELETING',
  'PENDING',
  'IN_PROGRESS',
  'SUSPENDING',
  'TERMINATING',
]);

export const microvmKeys = {
  images: IMAGES_KEY,
  baseImages: [...lambdaQueryKeys.all, 'microvm-base-images'],
  image: (name: string) => [...IMAGES_KEY, name],
  version: (name: string, version: string) => [...IMAGES_KEY, name, 'versions', version],
  microvms: MICROVMS_KEY,
  microvmsOfImage: (imageName: string) => [...MICROVMS_KEY, { imageName }],
  microvm: (id: string) => [...MICROVMS_KEY, id],
};

function isSettling(items: readonly { state: string }[]): boolean {
  return items.some((item) => SETTLING_STATES.has(item.state));
}

export function imageApiPath(name: string, suffix = ''): string {
  return `${IMAGES_PATH}/${encodeURIComponent(name)}${suffix}`;
}

function microvmApiPath(id: string, suffix = ''): string {
  return `${MICROVMS_PATH}/${encodeURIComponent(id)}${suffix}`;
}

export function useMicrovmImages(): UseQueryResult<MicrovmImageSummary[], ApiError> {
  return useQuery<MicrovmImageSummary[], ApiError>({
    queryKey: IMAGES_KEY,
    queryFn: async () => (await request<{ images: MicrovmImageSummary[] }>(IMAGES_PATH)).images,
    refetchInterval: ({ state }) => (isSettling(state.data ?? []) ? SETTLING_REFETCH_MS : false),
  });
}

export function useBaseImages(): UseQueryResult<BaseImage[], ApiError> {
  return useQuery<BaseImage[], ApiError>({
    queryKey: microvmKeys.baseImages,
    queryFn: async () =>
      (await request<{ baseImages: BaseImage[] }>('/lambda/microvm-base-images')).baseImages,
    staleTime: Infinity,
  });
}

export function useMicrovmImage(name: string): UseQueryResult<MicrovmImageDetail, ApiError> {
  return useQuery<MicrovmImageDetail, ApiError>({
    queryKey: microvmKeys.image(name),
    enabled: name !== '',
    queryFn: async () => (await request<{ image: MicrovmImageDetail }>(imageApiPath(name))).image,
    refetchInterval: ({ state }) =>
      state.data && isSettling([state.data, ...state.data.versions]) ? SETTLING_REFETCH_MS : false,
  });
}

export function useMicrovmImageVersion(
  name: string,
  version: string,
): UseQueryResult<MicrovmImageVersionDetail, ApiError> {
  return useQuery<MicrovmImageVersionDetail, ApiError>({
    queryKey: microvmKeys.version(name, version),
    queryFn: async () =>
      (
        await request<{ version: MicrovmImageVersionDetail }>(
          imageApiPath(name, `/versions/${encodeURIComponent(version)}`),
        )
      ).version,
    refetchInterval: ({ state }) =>
      state.data && isSettling([state.data, ...state.data.builds]) ? SETTLING_REFETCH_MS : false,
  });
}

/** Every MicroVM, or only those of one image. */
export function useMicrovms(imageName?: string): UseQueryResult<MicrovmSummary[], ApiError> {
  return useQuery<MicrovmSummary[], ApiError>({
    queryKey: imageName ? microvmKeys.microvmsOfImage(imageName) : MICROVMS_KEY,
    queryFn: async () =>
      (
        await request<{ microvms: MicrovmSummary[] }>(
          imageName ? `${MICROVMS_PATH}?image=${encodeURIComponent(imageName)}` : MICROVMS_PATH,
        )
      ).microvms,
    refetchInterval: ({ state }) => (isSettling(state.data ?? []) ? SETTLING_REFETCH_MS : false),
  });
}

export function useMicrovm(id: string): UseQueryResult<MicrovmDetail, ApiError> {
  return useQuery<MicrovmDetail, ApiError>({
    queryKey: microvmKeys.microvm(id),
    queryFn: async () => (await request<{ microvm: MicrovmDetail }>(microvmApiPath(id))).microvm,
    refetchInterval: ({ state }) =>
      state.data && isSettling([state.data]) ? SETTLING_REFETCH_MS : false,
  });
}

function useMicrovmMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: IMAGES_KEY }),
        queryClient.invalidateQueries({ queryKey: MICROVMS_KEY }),
      ]),
  });
}

export function useCreateMicrovmImage() {
  return useMicrovmMutation((input: CreateImageInput) =>
    request<{ image: MicrovmImageSummary }>(IMAGES_PATH, { method: 'POST', body: input }),
  );
}

export function useUpdateMicrovmImage(name: string) {
  return useMicrovmMutation((input: UpdateImageInput) =>
    request<void>(imageApiPath(name), { method: 'PUT', body: input }),
  );
}

export function useDeleteMicrovmImage() {
  return useDeleteMutation<string>({
    mutationFn: (name) => request<void>(imageApiPath(name), { method: 'DELETE' }),
    detailKey: microvmKeys.image,
    refreshes: [IMAGES_KEY, MICROVMS_KEY],
  });
}

export function useSetImageVersionStatus(name: string) {
  return useMicrovmMutation(
    ({ version, status }: { version: string; status: 'ACTIVE' | 'INACTIVE' }) =>
      request<void>(imageApiPath(name, `/versions/${encodeURIComponent(version)}`), {
        method: 'PUT',
        body: { status },
      }),
  );
}

export function useDeleteImageVersion(name: string) {
  return useMicrovmMutation((version: string) =>
    request<void>(imageApiPath(name, `/versions/${encodeURIComponent(version)}`), {
      method: 'DELETE',
    }),
  );
}

export function useRunMicrovm() {
  return useMicrovmMutation((input: RunMicrovmInput) =>
    request<{ microvm: MicrovmDetail }>(MICROVMS_PATH, { method: 'POST', body: input }),
  );
}

export function useChangeMicrovmState() {
  return useMicrovmMutation(({ id, action }: { id: string; action: MicrovmAction }) =>
    request<void>(microvmApiPath(id, '/state'), { method: 'POST', body: { action } }),
  );
}

export function useCreateAuthToken(id: string) {
  return useMutation<TokenHeaders, ApiError, { expirationInMinutes: number; port?: number }>({
    mutationFn: async (input) =>
      (
        await request<{ headers: TokenHeaders }>(microvmApiPath(id, '/auth-tokens'), {
          method: 'POST',
          body: input,
        })
      ).headers,
  });
}

export function useCreateShellToken(id: string) {
  return useMutation<TokenHeaders, ApiError, { expirationInMinutes: number }>({
    mutationFn: async (input) =>
      (
        await request<{ headers: TokenHeaders }>(microvmApiPath(id, '/shell-tokens'), {
          method: 'POST',
          body: input,
        })
      ).headers,
  });
}
