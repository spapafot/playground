import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { ecsPaths } from '../ecs-paths';

const AccountSettingsPage = lazy(async () => ({
  default: (await import('./AccountSettingsPage')).AccountSettingsPage,
}));
const EditAccountSettingsPage = lazy(async () => ({
  default: (await import('./EditAccountSettingsPage')).EditAccountSettingsPage,
}));

const ACCOUNT_SETTINGS_TITLE = 'Account settings';
const UPDATE_TITLE = 'Update account settings';
const ACCOUNT_SETTINGS_BREADCRUMB: Breadcrumb = {
  text: ACCOUNT_SETTINGS_TITLE,
  href: ecsPaths.accountSettings,
};

export const accountSettingsRoutes: ServiceRoute[] = [
  {
    path: ecsPaths.accountSettings,
    component: AccountSettingsPage,
    pageTitle: () => ACCOUNT_SETTINGS_TITLE,
    breadcrumbs: () => [ACCOUNT_SETTINGS_BREADCRUMB],
  },
  {
    path: ecsPaths.editAccountSettings,
    component: EditAccountSettingsPage,
    pageTitle: () => UPDATE_TITLE,
    breadcrumbs: () => [
      ACCOUNT_SETTINGS_BREADCRUMB,
      { text: UPDATE_TITLE, href: ecsPaths.editAccountSettings },
    ],
  },
];
