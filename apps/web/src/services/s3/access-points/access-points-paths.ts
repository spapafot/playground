import { S3_BASE_PATH } from '../s3-paths';
import type { AccessPointBucketType } from './access-points-types';

const ACCESS_POINTS_PATH = `${S3_BASE_PATH}/ap`;
const DIRECTORY_ACCESS_POINTS_PATH = `${S3_BASE_PATH}/directory-ap`;
/** Preselects the bucket on the create page, for "Create access point" on a bucket's tab. */
export const BUCKET_PARAM = 'bucket';

export const accessPointPaths = {
  list: ACCESS_POINTS_PATH,
  create: `${ACCESS_POINTS_PATH}/create`,
  detailPattern: `${ACCESS_POINTS_PATH}/:accessPoint`,
  editPolicyPattern: `${ACCESS_POINTS_PATH}/:accessPoint/policy/edit`,

  createForBucket: (bucketName: string) =>
    `${ACCESS_POINTS_PATH}/create?${BUCKET_PARAM}=${encodeURIComponent(bucketName)}`,
  detail: (name: string) => `${ACCESS_POINTS_PATH}/${encodeURIComponent(name)}`,
  editPolicy: (name: string) => `${ACCESS_POINTS_PATH}/${encodeURIComponent(name)}/policy/edit`,
};

export const directoryAccessPointPaths = {
  list: DIRECTORY_ACCESS_POINTS_PATH,
  create: `${DIRECTORY_ACCESS_POINTS_PATH}/create`,
  detailPattern: `${DIRECTORY_ACCESS_POINTS_PATH}/:accessPoint`,
  editPolicyPattern: `${DIRECTORY_ACCESS_POINTS_PATH}/:accessPoint/policy/edit`,
  editScopePattern: `${DIRECTORY_ACCESS_POINTS_PATH}/:accessPoint/scope/edit`,

  createForBucket: (bucketName: string) =>
    `${DIRECTORY_ACCESS_POINTS_PATH}/create?${BUCKET_PARAM}=${encodeURIComponent(bucketName)}`,
  detail: (name: string) => `${DIRECTORY_ACCESS_POINTS_PATH}/${encodeURIComponent(name)}`,
  editPolicy: (name: string) =>
    `${DIRECTORY_ACCESS_POINTS_PATH}/${encodeURIComponent(name)}/policy/edit`,
  editScope: (name: string) =>
    `${DIRECTORY_ACCESS_POINTS_PATH}/${encodeURIComponent(name)}/scope/edit`,
};

/** The pages of one kind of access point, which the console keeps apart. */
export function accessPointPathsFor(bucketType: AccessPointBucketType) {
  return bucketType === 'directory' ? directoryAccessPointPaths : accessPointPaths;
}
