import { request } from '../../../api/client';
import type {
  CopyImageInput,
  CreateImageInput,
  DeletedSnapshotResult,
  ImageScope,
  ImageSummary,
  LaunchPermissionsEdit,
  StoredLaunchPermissions,
} from './images-types';

const IMAGES_API_PATH = '/ec2/images';

function imagePath(imageId: string, suffix = ''): string {
  return `${IMAGES_API_PATH}/${encodeURIComponent(imageId)}${suffix}`;
}

/** AMI lookups and changes; the launch wizard's "Browse more AMIs" reuses the lookups. */
export const imagesApi = {
  listImages: async (scope: ImageScope): Promise<ImageSummary[]> =>
    (await request<{ images: ImageSummary[] }>(`${IMAGES_API_PATH}?scope=${scope}`)).images,

  getImage: async (imageId: string): Promise<ImageSummary> =>
    (await request<{ image: ImageSummary }>(imagePath(imageId))).image,

  /** Answers the new AMI's ID. */
  createImage: async (input: CreateImageInput): Promise<string> =>
    (await request<{ imageId: string }>(IMAGES_API_PATH, { method: 'POST', body: input })).imageId,

  /** Answers the copy's AMI ID. */
  copyImage: async (imageId: string, input: CopyImageInput): Promise<string> =>
    (
      await request<{ imageId: string }>(imagePath(imageId, '/copy'), {
        method: 'POST',
        body: input,
      })
    ).imageId,

  /** Answers the result for each snapshot it was asked to delete. */
  deregisterImage: async (
    imageId: string,
    deleteSnapshots: boolean,
  ): Promise<DeletedSnapshotResult[]> =>
    (
      await request<{ deletedSnapshots: DeletedSnapshotResult[] }>(
        `${imagePath(imageId)}?deleteSnapshots=${deleteSnapshots}`,
        { method: 'DELETE' },
      )
    ).deletedSnapshots,

  /** Null takes the deprecation back. */
  setDeprecationTime: (imageId: string, deprecateAt: string | null): Promise<void> =>
    request<void>(imagePath(imageId, '/deprecation'), { method: 'PUT', body: { deprecateAt } }),

  setEnabled: (imageId: string, enabled: boolean): Promise<void> =>
    request<void>(imagePath(imageId, '/state'), { method: 'PUT', body: { enabled } }),

  getLaunchPermissions: async (imageId: string): Promise<StoredLaunchPermissions> =>
    (
      await request<{ launchPermissions: StoredLaunchPermissions }>(
        imagePath(imageId, '/launch-permissions'),
      )
    ).launchPermissions,

  setLaunchPermissions: (imageId: string, permissions: LaunchPermissionsEdit): Promise<void> =>
    request<void>(imagePath(imageId, '/launch-permissions'), { method: 'PUT', body: permissions }),
};
