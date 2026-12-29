import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';
import { useMemo } from 'react';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys, invalidateEc2Areas } from '../ec2-query-keys';
import { POLL_INTERVAL_MS, invalidateAfterDelete } from '../volumes/volumes-queries';
import { groupAmiProducts } from './ami-catalog';
import { imagesApi } from './images-api';
import type {
  CopyImageInput,
  CreateImageInput,
  DeletedSnapshotResult,
  ImageScope,
  ImageSummary,
  LaunchPermissionsEdit,
  StoredLaunchPermissions,
} from './images-types';

export const imageQueryKeys = {
  list: (scope: ImageScope) => [...ec2QueryKeys.area('images'), 'list', scope] as const,
  detail: (imageId: string) => ec2QueryKeys.resource('images', imageId),
  launchPermissions: (imageId: string) =>
    [...ec2QueryKeys.resource('images', imageId), 'launch-permissions'] as const,
};

/** A created or copied AMI is pending for about a second in the emulator. */
export function isImagePending(image: ImageSummary): boolean {
  return image.state === 'pending';
}

/** The AMIs of a scope. Only "disabled" has the disabled ones: EC2 leaves them out elsewhere. */
export function useImages(scope: ImageScope): UseQueryResult<ImageSummary[], ApiError> {
  return useQuery<ImageSummary[], ApiError>({
    queryKey: imageQueryKeys.list(scope),
    queryFn: () => imagesApi.listImages(scope),
    refetchInterval: (query) => (query.state.data?.some(isImagePending) ? POLL_INTERVAL_MS : false),
  });
}

/** The AMI Catalog's cards for a scope, with the images they come from. */
export function useAmiProducts(scope: ImageScope) {
  const images = useImages(scope);
  const products = useMemo(() => groupAmiProducts(images.data ?? []), [images.data]);
  return { images, products };
}

export function useImage(
  imageId: string,
  options: { enabled?: boolean } = {},
): UseQueryResult<ImageSummary, ApiError> {
  return useQuery<ImageSummary, ApiError>({
    queryKey: imageQueryKeys.detail(imageId),
    queryFn: () => imagesApi.getImage(imageId),
    enabled: options.enabled,
    refetchInterval: (query) =>
      query.state.data && isImagePending(query.state.data) ? POLL_INTERVAL_MS : false,
  });
}

export function useLaunchPermissions(
  imageId: string,
): UseQueryResult<StoredLaunchPermissions, ApiError> {
  return useQuery<StoredLaunchPermissions, ApiError>({
    queryKey: imageQueryKeys.launchPermissions(imageId),
    queryFn: () => imagesApi.getLaunchPermissions(imageId),
  });
}

/** CreateImage also takes a snapshot of each volume, so the Snapshots lists refresh too. */
export function useCreateImage(): UseMutationResult<string, ApiError, CreateImageInput> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, CreateImageInput>({
    mutationFn: imagesApi.createImage,
    onSuccess: () => invalidateEc2Areas(queryClient, ['images', 'snapshots']),
  });
}

export function useCopyImage(imageId: string): UseMutationResult<string, ApiError, CopyImageInput> {
  const queryClient = useQueryClient();
  return useMutation<string, ApiError, CopyImageInput>({
    mutationFn: (input) => imagesApi.copyImage(imageId, input),
    onSuccess: () => invalidateEc2Areas(queryClient, ['images', 'snapshots']),
  });
}

interface DeregisterImageInput {
  imageId: string;
  deleteSnapshots: boolean;
}

export function useDeregisterImage(): UseMutationResult<
  DeletedSnapshotResult[],
  ApiError,
  DeregisterImageInput
> {
  const queryClient = useQueryClient();
  return useMutation<DeletedSnapshotResult[], ApiError, DeregisterImageInput>({
    mutationFn: ({ imageId, deleteSnapshots }) =>
      imagesApi.deregisterImage(imageId, deleteSnapshots),
    onSuccess: (_results, { imageId, deleteSnapshots }) =>
      Promise.all([
        invalidateAfterDelete(queryClient, 'images', imageId),
        deleteSnapshots ? invalidateEc2Areas(queryClient, ['snapshots']) : undefined,
      ]),
  });
}

/** Null takes the deprecation back. */
export function useSetDeprecationTime(
  imageId: string,
): UseMutationResult<void, ApiError, string | null> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, string | null>({
    mutationFn: (deprecateAt) => imagesApi.setDeprecationTime(imageId, deprecateAt),
    onSuccess: () => invalidateEc2Areas(queryClient, ['images']),
  });
}

/** Disabling an AMI also takes its launch permissions away, so its permissions refresh too. */
export function useSetImageEnabled(imageId: string): UseMutationResult<void, ApiError, boolean> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, boolean>({
    mutationFn: (enabled) => imagesApi.setEnabled(imageId, enabled),
    onSuccess: () => invalidateEc2Areas(queryClient, ['images']),
  });
}

/** Making an AMI public or private changes its Visibility in the lists, so they refresh too. */
export function useSetLaunchPermissions(
  imageId: string,
): UseMutationResult<void, ApiError, LaunchPermissionsEdit> {
  const queryClient = useQueryClient();
  return useMutation<void, ApiError, LaunchPermissionsEdit>({
    mutationFn: (permissions) => imagesApi.setLaunchPermissions(imageId, permissions),
    onSuccess: () => invalidateEc2Areas(queryClient, ['images']),
  });
}
