import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { cognitoPaths } from '../cognito-paths';
import {
  poolSectionRoute,
  poolSubRoute,
  routePoolId,
  USER_POOLS_BREADCRUMB,
} from '../cognito-route-helpers';
import { poolsPaths } from './pools-paths';

const UserPoolListPage = lazy(async () => ({
  default: (await import('./UserPoolListPage')).UserPoolListPage,
}));
const ProvisionedLimitsPage = lazy(async () => ({
  default: (await import('./ProvisionedLimitsPage')).ProvisionedLimitsPage,
}));
const SetUpApplicationPage = lazy(async () => ({
  default: (await import('./SetUpApplicationPage')).SetUpApplicationPage,
}));
const OverviewPage = lazy(async () => ({
  default: (await import('./OverviewPage')).OverviewPage,
}));
const FeaturePlanPage = lazy(async () => ({
  default: (await import('./FeaturePlanPage')).FeaturePlanPage,
}));
const PoolTagsPage = lazy(async () => ({
  default: (await import('./PoolTagsPage')).PoolTagsPage,
}));
const UserPoolSecurityPage = lazy(async () => ({
  default: (await import('./UserPoolSecurityPage')).UserPoolSecurityPage,
}));
const EditEncryptionPage = lazy(async () => ({
  default: (await import('./EditEncryptionPage')).EditEncryptionPage,
}));
const EditDeletionProtectionPage = lazy(async () => ({
  default: (await import('./EditDeletionProtectionPage')).EditDeletionProtectionPage,
}));

const SET_UP_TITLE = 'Set up resources for your application';
const EDIT_ENCRYPTION_TITLE = 'Edit encryption at rest';
const EDIT_DELETION_PROTECTION_TITLE = 'Edit deletion protection';

/** The user pools list, provisioned limits, the setup wizard and the pool's own settings pages. */
export const poolsRoutes: ServiceRoute[] = [
  {
    path: cognitoPaths.userPools,
    component: UserPoolListPage,
    pageTitle: () => 'User pools',
    breadcrumbs: () => [USER_POOLS_BREADCRUMB],
  },
  {
    path: cognitoPaths.provisionedLimits,
    component: ProvisionedLimitsPage,
    pageTitle: () => 'Provisioned limits',
    breadcrumbs: () => [
      USER_POOLS_BREADCRUMB,
      { text: 'Provisioned limits', href: cognitoPaths.provisionedLimits },
    ],
  },
  {
    path: cognitoPaths.setUpApplication,
    component: SetUpApplicationPage,
    pageTitle: () => SET_UP_TITLE,
    breadcrumbs: () => [{ text: SET_UP_TITLE, href: cognitoPaths.setUpApplication }],
    closesNavigation: true,
  },
  poolSectionRoute('overview', 'Overview', OverviewPage),
  poolSectionRoute('featurePlan', 'Feature plan', FeaturePlanPage),
  poolSectionRoute('tags', 'Tags', PoolTagsPage),
  poolSubRoute({
    path: poolsPaths.editDeletionProtectionPattern,
    section: 'userPoolSecurity',
    sectionText: 'User pool security',
    component: EditDeletionProtectionPage,
    pageTitle: () => EDIT_DELETION_PROTECTION_TITLE,
    crumbs: (params) => [
      {
        text: EDIT_DELETION_PROTECTION_TITLE,
        href: poolsPaths.editDeletionProtection(routePoolId(params)),
      },
    ],
    closesNavigation: true,
  }),
  poolSubRoute({
    path: poolsPaths.editEncryptionPattern,
    section: 'userPoolSecurity',
    sectionText: 'User pool security',
    component: EditEncryptionPage,
    pageTitle: () => EDIT_ENCRYPTION_TITLE,
    crumbs: (params) => [
      { text: EDIT_ENCRYPTION_TITLE, href: poolsPaths.editEncryption(routePoolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolSectionRoute('userPoolSecurity', 'User pool security', UserPoolSecurityPage),
];
