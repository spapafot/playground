import { S3_BASE_PATH } from '../s3-paths';

const ACCESS_POINTS_PATH = `${S3_BASE_PATH}/ap`;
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
