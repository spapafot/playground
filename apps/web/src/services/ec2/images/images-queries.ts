import { useQuery, type UseQueryResult } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { ApiError } from '../../../api/client';
import { ec2QueryKeys } from '../ec2-query-keys';
import { groupAmiProducts } from './ami-catalog';
import { imagesApi } from './images-api';
import type { ImageScope, ImageSummary } from './images-types';

// The emulator's AMIs never change while it runs: it cannot create, copy or deregister one
const IMAGES_STALE_TIME_MS = 5 * 60 * 1000;

export const imageQueryKeys = {
  list: (scope: ImageScope) => [...ec2QueryKeys.area('images'), 'list', scope] as const,
  detail: (imageId: string) => ec2QueryKeys.resource('images', imageId),
};

/** The AMIs of a scope: "public" for the Amazon AMIs, "self" for the account's own (none). */
export function useImages(scope: ImageScope): UseQueryResult<ImageSummary[], ApiError> {
  return useQuery<ImageSummary[], ApiError>({
    queryKey: imageQueryKeys.list(scope),
    queryFn: () => imagesApi.listImages(scope),
    staleTime: IMAGES_STALE_TIME_MS,
  });
}

/** The AMI Catalog's cards for a scope, with the images they come from. */
export function useAmiProducts(scope: ImageScope) {
  const images = useImages(scope);
  const products = useMemo(() => groupAmiProducts(images.data ?? []), [images.data]);
  return { images, products };
}

export function useImage(imageId: string): UseQueryResult<ImageSummary, ApiError> {
  return useQuery<ImageSummary, ApiError>({
    queryKey: imageQueryKeys.detail(imageId),
    queryFn: () => imagesApi.getImage(imageId),
    staleTime: IMAGES_STALE_TIME_MS,
  });
}
