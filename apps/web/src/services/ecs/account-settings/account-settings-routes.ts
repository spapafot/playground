import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { ecsPaths } from '../ecs-paths';

const NotBuiltPage = lazy(async () => ({
  default: (await import('../NotBuiltPage')).NotBuiltPage,
}));

const ACCOUNT_SETTINGS_TITLE = 'Account settings';
const ACCOUNT_SETTINGS_BREADCRUMB: Breadcrumb = {
  text: ACCOUNT_SETTINGS_TITLE,
  href: ecsPaths.accountSettings,
};

export const accountSettingsRoutes: ServiceRoute[] = [
  {
    path: ecsPaths.accountSettings,
    component: NotBuiltPage,
    pageTitle: () => ACCOUNT_SETTINGS_TITLE,
    breadcrumbs: () => [ACCOUNT_SETTINGS_BREADCRUMB],
  },
];
