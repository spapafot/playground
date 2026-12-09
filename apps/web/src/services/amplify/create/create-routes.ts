import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { amplifyPaths } from '../amplify-paths';

const CreateSourcePage = lazy(async () => ({
  default: (await import('./CreateSourcePage')).CreateSourcePage,
}));
const RepoBranchPage = lazy(async () => ({
  default: (await import('./RepoBranchPage')).RepoBranchPage,
}));
const AppSettingsPage = lazy(async () => ({
  default: (await import('./AppSettingsPage')).AppSettingsPage,
}));
const ReviewPage = lazy(async () => ({
  default: (await import('./ReviewPage')).ReviewPage,
}));
const ManualDeployPage = lazy(async () => ({
  default: (await import('./ManualDeployPage')).ManualDeployPage,
}));

/** Amplify draws its own header and crumbs; these feed the document title and search. */
export const createRoutes: ServiceRoute[] = [
  {
    path: '/amplify/create/add-repo',
    component: CreateSourcePage,
    pageTitle: () => 'Create app: Step 1 - Choose source code provider',
    breadcrumbs: () => [{ text: 'Create new app', href: amplifyPaths.createSource }],
  },
  {
    path: '/amplify/create/repo-branch',
    component: RepoBranchPage,
    pageTitle: () => 'Create app: Step 2 - Add repository and branch',
    breadcrumbs: () => [{ text: 'Create new app', href: amplifyPaths.createRepoBranch }],
  },
  {
    path: '/amplify/create/app-settings',
    component: AppSettingsPage,
    pageTitle: () => 'Create app: Step 3 - App settings',
    breadcrumbs: () => [{ text: 'Create new app', href: amplifyPaths.createAppSettings }],
  },
  {
    path: '/amplify/create/review',
    component: ReviewPage,
    pageTitle: () => 'Create app: Step 4 - Review',
    breadcrumbs: () => [{ text: 'Create new app', href: amplifyPaths.createReview }],
  },
  {
    path: '/amplify/create/manual-deploy/configure',
    component: ManualDeployPage,
    pageTitle: () => 'Create app: Start a manual deployment',
    breadcrumbs: () => [{ text: 'Create new app', href: amplifyPaths.manualDeploy }],
  },
];
