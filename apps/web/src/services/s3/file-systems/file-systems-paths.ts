import { S3_BASE_PATH, TAB_PARAM } from '../s3-paths';

const FILE_SYSTEMS_PATH = `${S3_BASE_PATH}/file-systems`;
/** Fills in the S3 URI on the create page, for "Create file system" on a bucket's tab. */
export const BUCKET_PARAM = 'bucket';

export const FILE_SYSTEM_TAB_IDS = [
  'overview',
  'access-points',
  'mount-targets',
  'synchronization',
  'permissions',
  'tags',
] as const;
export type FileSystemTabId = (typeof FILE_SYSTEM_TAB_IDS)[number];

function detail(id: string): string {
  return `${FILE_SYSTEMS_PATH}/${encodeURIComponent(id)}`;
}

export const fileSystemPaths = {
  list: FILE_SYSTEMS_PATH,
  create: `${FILE_SYSTEMS_PATH}/create`,
  detailPattern: `${FILE_SYSTEMS_PATH}/:fileSystem`,
  createAccessPointPattern: `${FILE_SYSTEMS_PATH}/:fileSystem/access-points/create`,
  accessPointPattern: `${FILE_SYSTEMS_PATH}/:fileSystem/access-points/:accessPoint`,
  editPolicyPattern: `${FILE_SYSTEMS_PATH}/:fileSystem/policy/edit`,

  createForBucket: (bucketName: string) =>
    `${FILE_SYSTEMS_PATH}/create?${BUCKET_PARAM}=${encodeURIComponent(bucketName)}`,
  detail,
  tab: (id: string, tabId: FileSystemTabId) => `${detail(id)}?${TAB_PARAM}=${tabId}`,
  createAccessPoint: (id: string) => `${detail(id)}/access-points/create`,
  accessPoint: (id: string, accessPointId: string) =>
    `${detail(id)}/access-points/${encodeURIComponent(accessPointId)}`,
  editPolicy: (id: string) => `${detail(id)}/policy/edit`,
};
