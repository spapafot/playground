export const ECR_BASE_PATH = '/ecr';

const REPOSITORIES_PATH = `${ECR_BASE_PATH}/private-registry/repositories`;
const FEATURES_SETTINGS_PATH = `${ECR_BASE_PATH}/private-registry/features-settings`;
const CACHE_RULES_PATH = `${FEATURES_SETTINGS_PATH}/pull-through-cache`;
const TEMPLATES_PATH = `${FEATURES_SETTINGS_PATH}/creation-templates`;
export const REPOSITORY_TAB_SEARCH_PARAM = 'tab';

export type RepositoryTabId = 'summary' | 'images' | 'lifecycle' | 'permissions' | 'tags';
export const DEFAULT_REPOSITORY_TAB: RepositoryTabId = 'images';

// Repository names can hold "/" (namespaces), so each name is one URL-encoded path segment
function repositoryPath(name: string, tab?: RepositoryTabId): string {
  const path = `${REPOSITORIES_PATH}/${encodeURIComponent(name)}`;
  return tab ? `${path}?${REPOSITORY_TAB_SEARCH_PARAM}=${tab}` : path;
}

export const ecrPaths = {
  featuresSettings: FEATURES_SETTINGS_PATH,
  registryPermissions: `${FEATURES_SETTINGS_PATH}/permissions`,
  replication: `${FEATURES_SETTINGS_PATH}/replication`,
  editScanning: `${FEATURES_SETTINGS_PATH}/scanning/edit`,
  cacheRules: CACHE_RULES_PATH,
  createCacheRule: `${CACHE_RULES_PATH}/create`,
  creationTemplates: TEMPLATES_PATH,
  createCreationTemplate: `${TEMPLATES_PATH}/create`,
  editCreationTemplatePattern: `${TEMPLATES_PATH}/edit/:prefix`,
  editCreationTemplate: (prefix: string) => `${TEMPLATES_PATH}/edit/${encodeURIComponent(prefix)}`,
  repositories: REPOSITORIES_PATH,
  // "create" is not a valid target for the :name routes; register it before them
  createRepository: `${REPOSITORIES_PATH}/create`,
  repositoryPattern: `${REPOSITORIES_PATH}/:name`,
  editRepositoryPattern: `${REPOSITORIES_PATH}/:name/edit`,
  imagePattern: `${REPOSITORIES_PATH}/:name/images/:digest`,
  repository: repositoryPath,
  editRepository: (name: string) => `${repositoryPath(name)}/edit`,
  image: (name: string, digest: string) =>
    `${repositoryPath(name)}/images/${encodeURIComponent(digest)}`,
};
