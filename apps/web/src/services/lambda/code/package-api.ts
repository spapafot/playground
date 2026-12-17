import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { API_BASE_PATH, request, type ApiError } from '../../../api/client';
import { toPackageSource, type PackageDraft } from '../components/package-source';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';
import type { FunctionDetail } from '../lambda-types';
import { useFunctionMutation } from '../use-function-mutation';

/** Where the browser downloads the function's .zip file. */
export function packageDownloadUrl(functionName: string, qualifier?: string): string {
  const query = qualifier ? `?qualifier=${encodeURIComponent(qualifier)}` : '';
  return `${API_BASE_PATH}${functionApiPath(functionName)}/package${query}`;
}

/** Replaces the whole package and loads the new files into the editor. */
export function useUpdatePackage(
  functionName: string,
): UseMutationResult<FunctionDetail, ApiError, PackageDraft> {
  const queryClient = useQueryClient();
  return useMutation<FunctionDetail, ApiError, PackageDraft>({
    mutationFn: async (draft) =>
      (
        await request<{ function: FunctionDetail }>(`${functionApiPath(functionName)}/package`, {
          method: 'PUT',
          body: await toPackageSource(draft),
        })
      ).function,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functions, exact: true }),
        queryClient.invalidateQueries({ queryKey: lambdaQueryKeys.functionScope(functionName) }),
      ]);
    },
  });
}

export type UpdateRuntimeOn = 'Auto' | 'FunctionUpdate' | 'Manual';

export interface RuntimeManagement {
  updateRuntimeOn: UpdateRuntimeOn;
  /** Only set when the runtime version is pinned ("Manual"). */
  runtimeVersionArn: string | null;
}

export interface RuntimeManagementInput {
  updateRuntimeOn: UpdateRuntimeOn;
  runtimeVersionArn?: string;
}

export function useRuntimeManagement(
  functionName: string,
  qualifier?: string,
): UseQueryResult<RuntimeManagement, ApiError> {
  const query = qualifier ? `?qualifier=${encodeURIComponent(qualifier)}` : '';
  return useQuery<RuntimeManagement, ApiError>({
    queryKey: [
      ...lambdaQueryKeys.functionScope(functionName),
      'runtime-management',
      qualifier ?? null,
    ],
    queryFn: async () =>
      (
        await request<{ runtimeManagement: RuntimeManagement }>(
          `${functionApiPath(functionName)}/runtime-management${query}`,
        )
      ).runtimeManagement,
  });
}

export function useSetRuntimeManagement(
  functionName: string,
): UseMutationResult<unknown, ApiError, RuntimeManagementInput> {
  return useFunctionMutation(functionName, (input: RuntimeManagementInput) =>
    request<unknown>(`${functionApiPath(functionName)}/runtime-management`, {
      method: 'PUT',
      body: input,
    }),
  );
}

export interface RuntimeSettingsInput {
  runtime?: string;
  handler?: string;
  architecture?: string;
}

/** Runtime and handler are configuration; the architecture only changes with the code. */
export function useUpdateRuntimeSettings(
  functionName: string,
): UseMutationResult<void, ApiError, RuntimeSettingsInput> {
  return useFunctionMutation(
    functionName,
    async ({ runtime, handler, architecture }: RuntimeSettingsInput) => {
      if (runtime !== undefined || handler !== undefined) {
        await request<unknown>(`${functionApiPath(functionName)}/configuration`, {
          method: 'PATCH',
          body: { runtime, handler },
        });
      }
      if (architecture !== undefined) {
        await request<unknown>(`${functionApiPath(functionName)}/architecture`, {
          method: 'PUT',
          body: { architecture },
        });
      }
    },
  );
}
