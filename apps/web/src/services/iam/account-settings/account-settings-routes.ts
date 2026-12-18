import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { iamPaths } from '../iam-paths';

const AccountSettingsPage = lazy(async () => ({
  default: (await import('./AccountSettingsPage')).AccountSettingsPage,
}));
const EditPasswordPolicyPage = lazy(async () => ({
  default: (await import('./EditPasswordPolicyPage')).EditPasswordPolicyPage,
}));

export const ACCOUNT_SETTINGS_TITLE = 'Account settings';
const EDIT_PASSWORD_POLICY_TITLE = 'Edit password policy';
const ACCOUNT_SETTINGS_BREADCRUMB: Breadcrumb = {
  text: ACCOUNT_SETTINGS_TITLE,
  href: iamPaths.accountSettings,
};

export const ACCOUNT_SETTINGS_ROUTES: ServiceRoute[] = [
  {
    path: iamPaths.accountSettings,
    component: AccountSettingsPage,
    pageTitle: () => ACCOUNT_SETTINGS_TITLE,
    breadcrumbs: () => [ACCOUNT_SETTINGS_BREADCRUMB],
  },
  {
    path: iamPaths.editPasswordPolicy,
    component: EditPasswordPolicyPage,
    pageTitle: () => EDIT_PASSWORD_POLICY_TITLE,
    breadcrumbs: () => [
      ACCOUNT_SETTINGS_BREADCRUMB,
      { text: EDIT_PASSWORD_POLICY_TITLE, href: iamPaths.editPasswordPolicy },
    ],
    closesNavigation: true,
  },
];
