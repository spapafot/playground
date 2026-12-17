const DIRECTORY_BUCKETS_PATH = '/s3/directory-buckets';

export const directoryBucketPaths = {
  list: DIRECTORY_BUCKETS_PATH,
  create: `${DIRECTORY_BUCKETS_PATH}/create`,
  // The parameter is "bucket", as on the general purpose pages, so both read it the same way
  detailPattern: `${DIRECTORY_BUCKETS_PATH}/:bucket`,
  editPolicyPattern: `${DIRECTORY_BUCKETS_PATH}/:bucket/policy/edit`,

  detail: (name: string) => `${DIRECTORY_BUCKETS_PATH}/${encodeURIComponent(name)}`,
  editPolicy: (name: string) => `${DIRECTORY_BUCKETS_PATH}/${encodeURIComponent(name)}/policy/edit`,
};
