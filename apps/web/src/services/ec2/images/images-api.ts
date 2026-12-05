import { request } from '../../../api/client';
import type { ImageScope, ImageSummary } from './images-types';

const IMAGES_API_PATH = '/ec2/images';

/** Read-only AMI lookups; the launch wizard's "Browse more AMIs" reuses them. */
export const imagesApi = {
  listImages: async (scope: ImageScope): Promise<ImageSummary[]> =>
    (await request<{ images: ImageSummary[] }>(`${IMAGES_API_PATH}?scope=${scope}`)).images,

  getImage: async (imageId: string): Promise<ImageSummary> =>
    (await request<{ image: ImageSummary }>(`${IMAGES_API_PATH}/${encodeURIComponent(imageId)}`))
      .image,
};
