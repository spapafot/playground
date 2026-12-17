import { TAB_PARAM } from '../s3-paths';
import type { TableId } from './table-buckets-types';

const TABLE_BUCKETS_PATH = '/s3/table-buckets';

function bucketPath(bucketName: string): string {
  return `${TABLE_BUCKETS_PATH}/${encodeURIComponent(bucketName)}`;
}

function tablePath({ bucketName, namespace, name }: TableId): string {
  return `${bucketPath(bucketName)}/tables/${encodeURIComponent(namespace)}/${encodeURIComponent(name)}`;
}

export const tableBucketPaths = {
  list: TABLE_BUCKETS_PATH,
  create: `${TABLE_BUCKETS_PATH}/create`,
  bucketPattern: `${TABLE_BUCKETS_PATH}/:bucket`,
  editBucketPolicyPattern: `${TABLE_BUCKETS_PATH}/:bucket/policy/edit`,
  createTablePattern: `${TABLE_BUCKETS_PATH}/:bucket/create-table`,
  tablePattern: `${TABLE_BUCKETS_PATH}/:bucket/tables/:namespace/:table`,
  editTablePolicyPattern: `${TABLE_BUCKETS_PATH}/:bucket/tables/:namespace/:table/policy/edit`,

  bucket: bucketPath,
  bucketTab: (bucketName: string, tabId: string) =>
    `${bucketPath(bucketName)}?${TAB_PARAM}=${tabId}`,
  editBucketPolicy: (bucketName: string) => `${bucketPath(bucketName)}/policy/edit`,
  createTable: (bucketName: string) => `${bucketPath(bucketName)}/create-table`,
  table: tablePath,
  tableTab: (id: TableId, tabId: string) => `${tablePath(id)}?${TAB_PARAM}=${tabId}`,
  editTablePolicy: (id: TableId) => `${tablePath(id)}/policy/edit`,
};
