/** What ECR calls the prefix that stands for every repository. */
export const ROOT_PREFIX = 'ROOT';

// AWS's pattern: a repository name that may end with "/", or ROOT
export const REGISTRY_PREFIX_PATTERN =
  /^(?:[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*(?:\/[a-z0-9]+(?:(?:\.|_|__|-+)[a-z0-9]+)*)*\/?|ROOT)$/;
