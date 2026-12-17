import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import { API_BASE_PATH, request, type ApiError } from '../../../api/client';
import type { PackageSource } from '../components/package-source';
import { functionApiPath } from '../lambda-api';
import { lambdaQueryKeys } from '../lambda-queries';

export interface LayerVersion {
  layerName: string;
  version: number;
  layerVersionArn: string;
  description: string;
  createdDate: string | null;
  compatibleRuntimes: string[];
  compatibleArchitectures: string[];
  licenseInfo: string;
}

export interface LayerVersionDetail extends LayerVersion {
  codeSize: number;
  codeSha256: string;
  functionNames: string[];
}

/** A function's layer, in the order Lambda applies them. */
export interface FunctionLayerDetail {
  mergeOrder: number;
  layerVersionArn: string;
  layerName: string;
  version: number;
  /** Null when the layer version can't be read any more. */
  compatibleRuntimes: string[] | null;
  compatibleArchitectures: string[] | null;
}

export interface PublishLayerInput {
  layerName: string;
  description: string;
  licenseInfo: string;
  compatibleRuntimes: string[];
  compatibleArchitectures: string[];
  content: PackageSource;
}

export interface LayerVersionKey {
  layerName: string;
  version: number;
}

const LAYERS_PATH = '/lambda/layers';
const LAYERS_KEY = [...lambdaQueryKeys.all, 'layers'];

function versionsPath(layerName: string): string {
  return `${LAYERS_PATH}/${encodeURIComponent(layerName)}/versions`;
}

/** Where the browser downloads the version's .zip file. */
export function layerDownloadUrl({ layerName, version }: LayerVersionKey): string {
  return `${API_BASE_PATH}${versionsPath(layerName)}/${version}/package`;
}

export function useLayers(): UseQueryResult<LayerVersion[], ApiError> {
  return useQuery<LayerVersion[], ApiError>({
    queryKey: LAYERS_KEY,
    queryFn: async () => (await request<{ layers: LayerVersion[] }>(LAYERS_PATH)).layers,
  });
}

/** Newest first. Disabled while no layer is chosen. */
export function useLayerVersions(layerName: string): UseQueryResult<LayerVersion[], ApiError> {
  return useQuery<LayerVersion[], ApiError>({
    queryKey: [...LAYERS_KEY, layerName],
    enabled: layerName !== '',
    queryFn: async () =>
      (await request<{ layerVersions: LayerVersion[] }>(versionsPath(layerName))).layerVersions,
  });
}

export function useLayerVersion({
  layerName,
  version,
}: LayerVersionKey): UseQueryResult<LayerVersionDetail, ApiError> {
  return useQuery<LayerVersionDetail, ApiError>({
    queryKey: [...LAYERS_KEY, layerName, version],
    queryFn: async () =>
      (await request<{ layerVersion: LayerVersionDetail }>(`${versionsPath(layerName)}/${version}`))
        .layerVersion,
  });
}

export function useFunctionLayers(
  functionName: string,
  qualifier?: string,
): UseQueryResult<FunctionLayerDetail[], ApiError> {
  const query = qualifier ? `?qualifier=${encodeURIComponent(qualifier)}` : '';
  return useQuery<FunctionLayerDetail[], ApiError>({
    queryKey: [...lambdaQueryKeys.functionScope(functionName), 'layers', qualifier ?? null],
    queryFn: async () =>
      (
        await request<{ layers: FunctionLayerDetail[] }>(
          `${functionApiPath(functionName)}/layers${query}`,
        )
      ).layers,
  });
}

/** Creates the layer, or a new version when it exists. */
export function usePublishLayer(
  isNewLayer: boolean,
): UseMutationResult<LayerVersion, ApiError, PublishLayerInput> {
  const queryClient = useQueryClient();
  return useMutation<LayerVersion, ApiError, PublishLayerInput>({
    mutationFn: async ({ layerName, ...version }) =>
      (
        await request<{ layerVersion: LayerVersion }>(
          isNewLayer ? LAYERS_PATH : versionsPath(layerName),
          { method: 'POST', body: isNewLayer ? { layerName, ...version } : version },
        )
      ).layerVersion,
    onSettled: () => queryClient.invalidateQueries({ queryKey: LAYERS_KEY }),
  });
}

export function useDeleteLayerVersion(): UseMutationResult<void, ApiError, LayerVersionKey> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, LayerVersionKey>({
    mutationFn: ({ layerName, version }) =>
      request<void>(`${versionsPath(layerName)}/${version}`, { method: 'DELETE' }),
    onSuccess: (_result, { layerName }) => {
      // Not the open page's own query: it would load the deleted version again
      queryClient.removeQueries({ queryKey: [...LAYERS_KEY, layerName], type: 'inactive' });
      return queryClient.invalidateQueries({ queryKey: LAYERS_KEY, exact: true });
    },
  });
}
