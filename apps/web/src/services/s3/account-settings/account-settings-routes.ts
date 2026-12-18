import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { accountSettingsPaths } from './account-settings-paths';

const AccountSettingsPage = lazy(async () => ({
  default: (await import('./AccountSettingsPage')).AccountSettingsPage,
}));
const EditAccountPublicAccessPage = lazy(async () => ({
  default: (await import('./EditAccountPublicAccessPage')).EditAccountPublicAccessPage,
}));

const SETTINGS_TITLE = 'Account and organization settings';
const EDIT_TITLE = 'Edit Block Public Access settings for this account';
const SETTINGS_BREADCRUMB: Breadcrumb = {
  text: SETTINGS_TITLE,
  href: accountSettingsPaths.overview,
};

export const accountSettingsRoutes: ServiceRoute[] = [
  {
    path: accountSettingsPaths.overview,
    component: AccountSettingsPage,
    pageTitle: () => SETTINGS_TITLE,
    breadcrumbs: () => [SETTINGS_BREADCRUMB],
  },
  {
    path: accountSettingsPaths.editPublicAccess,
    component: EditAccountPublicAccessPage,
    pageTitle: () => EDIT_TITLE,
    breadcrumbs: () => [
      SETTINGS_BREADCRUMB,
      { text: EDIT_TITLE, href: accountSettingsPaths.editPublicAccess },
    ],
    closesNavigation: true,
  },
];
