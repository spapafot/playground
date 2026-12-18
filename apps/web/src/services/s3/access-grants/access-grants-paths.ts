import { S3_BASE_PATH, TAB_PARAM } from '../s3-paths';

const ACCESS_GRANTS_PATH = `${S3_BASE_PATH}/access-grants`;

export const ACCESS_GRANTS_TAB_IDS = ['grants', 'locations', 'properties', 'permissions'] as const;
export type AccessGrantsTabId = (typeof ACCESS_GRANTS_TAB_IDS)[number];

export const accessGrantsPaths = {
  overview: ACCESS_GRANTS_PATH,
  registerLocation: `${ACCESS_GRANTS_PATH}/register-location`,
  createGrant: `${ACCESS_GRANTS_PATH}/create-grant`,
  editPolicy: `${ACCESS_GRANTS_PATH}/policy/edit`,

  tab: (tabId: AccessGrantsTabId) => `${ACCESS_GRANTS_PATH}?${TAB_PARAM}=${tabId}`,
};
