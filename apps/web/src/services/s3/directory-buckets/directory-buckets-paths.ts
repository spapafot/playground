const DIRECTORY_BUCKETS_PATH = '/s3/directory-buckets';

export const directoryBucketPaths = {
  list: DIRECTORY_BUCKETS_PATH,
  create: `${DIRECTORY_BUCKETS_PATH}/create`,
  // The parameter is "bucket", as on the general purpose pages, so both read it the same way
  detailPattern: `${DIRECTORY_BUCKETS_PATH}/:bucket`,
  editPolicyPattern: `${DIRECTORY_BUCKETS_PATH}/:bucket/policy/edit`,
  createLifecycleRulePattern: `${DIRECTORY_BUCKETS_PATH}/:bucket/lifecycle/create`,
  editLifecycleRulePattern: `${DIRECTORY_BUCKETS_PATH}/:bucket/lifecycle/:rule/edit`,

  detail: (name: string) => `${DIRECTORY_BUCKETS_PATH}/${encodeURIComponent(name)}`,
  editPolicy: (name: string) => `${DIRECTORY_BUCKETS_PATH}/${encodeURIComponent(name)}/policy/edit`,
  createLifecycleRule: (name: string) =>
    `${DIRECTORY_BUCKETS_PATH}/${encodeURIComponent(name)}/lifecycle/create`,
  editLifecycleRule: (name: string, ruleId: string) =>
    `${DIRECTORY_BUCKETS_PATH}/${encodeURIComponent(name)}/lifecycle/${encodeURIComponent(ruleId)}/edit`,
};
