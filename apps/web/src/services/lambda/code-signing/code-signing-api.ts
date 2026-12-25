import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import { useDeleteMutation } from '../use-delete-mutation';
import { useFunctionMutation } from '../use-function-mutation';

export type UntrustedArtifactPolicy = 'Warn' | 'Enforce';

export interface CodeSigningConfig {
  id: string;
  arn: string;
  description: string;
  signingProfileVersionArns: string[];
  untrustedArtifactPolicy: UntrustedArtifactPolicy;
  lastModified: string | null;
}

export interface CodeSigningConfigDetail extends CodeSigningConfig {
  functionArns: string[];
}

export type CodeSigningConfigInput = Pick<
  CodeSigningConfig,
  'description' | 'signingProfileVersionArns' | 'untrustedArtifactPolicy'
>;

/** Only what changed. A new list of profiles comes with the one that the form opened with. */
export interface UpdateCodeSigningConfigInput extends Partial<CodeSigningConfigInput> {
  loaded?: Pick<CodeSigningConfig, 'signingProfileVersionArns'>;
}

export interface CreateCodeSigningConfigInput extends CodeSigningConfigInput {
  tags: Record<string, string>;
}

const CONFIGS_PATH = '/lambda/code-signing-configs';
const CONFIGS_KEY = [...lambdaQueryKeys.all, 'code-signing-configs'];

function configPath(arn: string): string {
  return `${CONFIGS_PATH}/${encodeURIComponent(arn)}`;
}

export function useCodeSigningConfigs(): UseQueryResult<CodeSigningConfig[], ApiError> {
  return useQuery<CodeSigningConfig[], ApiError>({
    queryKey: CONFIGS_KEY,
    queryFn: async () =>
      (await request<{ codeSigningConfigs: CodeSigningConfig[] }>(CONFIGS_PATH)).codeSigningConfigs,
  });
}

export function useCodeSigningConfig(
  arn: string,
): UseQueryResult<CodeSigningConfigDetail, ApiError> {
  return useQuery<CodeSigningConfigDetail, ApiError>({
    queryKey: [...CONFIGS_KEY, arn],
    queryFn: async () =>
      (await request<{ codeSigningConfig: CodeSigningConfigDetail }>(configPath(arn)))
        .codeSigningConfig,
  });
}

function useConfigMutation<Result, Input>(
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: CONFIGS_KEY }),
  });
}

export function useCreateCodeSigningConfig(): UseMutationResult<
  CodeSigningConfig,
  ApiError,
  CreateCodeSigningConfigInput
> {
  return useConfigMutation(
    async (input: CreateCodeSigningConfigInput) =>
      (
        await request<{ codeSigningConfig: CodeSigningConfig }>(CONFIGS_PATH, {
          method: 'POST',
          body: input,
        })
      ).codeSigningConfig,
  );
}

export function useUpdateCodeSigningConfig(
  arn: string,
): UseMutationResult<unknown, ApiError, UpdateCodeSigningConfigInput> {
  return useConfigMutation((input: UpdateCodeSigningConfigInput) =>
    request<unknown>(configPath(arn), { method: 'PUT', body: input }),
  );
}

export function useDeleteCodeSigningConfig(): UseMutationResult<void, ApiError, string> {
  return useDeleteMutation<string>({
    mutationFn: (arn) => request<void>(configPath(arn), { method: 'DELETE' }),
    detailKey: (arn) => [...CONFIGS_KEY, arn],
    refreshes: [CONFIGS_KEY],
  });
}

/** Null when the function's deployments are not checked. */
export function useFunctionCodeSigningConfig(
  functionName: string,
): UseQueryResult<CodeSigningConfig | null, ApiError> {
  return useQuery<CodeSigningConfig | null, ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'code-signing-config'],
    queryFn: async () =>
      (
        await request<{ codeSigningConfig: CodeSigningConfig | null }>(
          `${functionApiPath(functionName)}/code-signing-config`,
        )
      ).codeSigningConfig,
  });
}

/** Null stops checking the function's deployments. */
export function useSetFunctionCodeSigningConfig(
  functionName: string,
): UseMutationResult<void, ApiError, string | null> {
  return useFunctionMutation(functionName, (codeSigningConfigArn: string | null) =>
    request<void>(`${functionApiPath(functionName)}/code-signing-config`, {
      method: 'PUT',
      body: { codeSigningConfigArn },
    }),
  );
}
