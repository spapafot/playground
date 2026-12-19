import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const SettingsPage = lazy(async () => ({
  default: (await import('./SettingsPage')).SettingsPage,
}));
const EditSettingsPage = lazy(async () => ({
  default: (await import('./EditSettingsPage')).EditSettingsPage,
}));

export const SETTINGS_TITLE = 'Settings';
const SETTINGS_BREADCRUMB: Breadcrumb = { text: SETTINGS_TITLE, href: apigatewayPaths.settings };

export const ACCOUNT_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.settings,
    component: SettingsPage,
    pageTitle: () => SETTINGS_TITLE,
    breadcrumbs: () => [SETTINGS_BREADCRUMB],
  },
  {
    path: apigatewayPaths.editSettings,
    component: EditSettingsPage,
    pageTitle: () => `Edit settings | ${SETTINGS_TITLE}`,
    breadcrumbs: () => [
      SETTINGS_BREADCRUMB,
      { text: 'Edit settings', href: apigatewayPaths.editSettings },
    ],
    closesNavigation: true,
  },
];
