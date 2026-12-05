import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { KEY_TAB_TITLES, KMS_BASE_PATH, kmsPaths, readKeyTab } from './kms-paths';
import type { KeyManager } from './kms-types';

const CustomerManagedKeysPage = lazy(async () => ({
  default: (await import('./keys/CustomerManagedKeysPage')).CustomerManagedKeysPage,
}));
const AwsManagedKeysPage = lazy(async () => ({
  default: (await import('./keys/AwsManagedKeysPage')).AwsManagedKeysPage,
}));
const CreateKeyPage = lazy(async () => ({
  default: (await import('./create/CreateKeyPage')).CreateKeyPage,
}));
const KeyPage = lazy(async () => ({
  default: (await import('./key/KeyPage')).KeyPage,
}));

const CUSTOMER_KEYS_TITLE = 'Customer managed keys';
const AWS_KEYS_TITLE = 'AWS managed keys';
const CREATE_TITLE = 'Create key';

const CUSTOMER_KEYS_BREADCRUMB: Breadcrumb = {
  text: CUSTOMER_KEYS_TITLE,
  href: kmsPaths.customerKeys,
};
const AWS_KEYS_BREADCRUMB: Breadcrumb = { text: AWS_KEYS_TITLE, href: kmsPaths.awsKeys };

function keyIdOf(params: RouteParams): string {
  return params.keyId ?? '';
}

/**
 * "<key id> - Key policy", as the console titles a key page with its tab. The key page moves a
 * key to its own manager's route, so the route tells which tabs exist.
 */
function keyPageTitle(keyManager: KeyManager) {
  return (params: RouteParams, searchParams: URLSearchParams): string =>
    `${keyIdOf(params)} - ${KEY_TAB_TITLES[readKeyTab(searchParams, keyManager)]}`;
}

export const kmsService: ServiceDefinition = {
  id: 'kms',
  name: 'KMS',
  // The console's breadcrumb root
  fullName: 'KMS',
  navigationTitle: 'Key Management Service (KMS)',
  documentTitleName: 'Key Management Service',
  description: 'Create and control the keys that encrypt your data',
  category: 'Security, Identity, & Compliance',
  icon: SERVICE_ICONS.kms,
  basePath: KMS_BASE_PATH,
  homePath: kmsPaths.customerKeys,
  // The console's order; Keys shared with me and Custom key stores are left out
  navItems: [
    { type: 'link', text: AWS_KEYS_TITLE, href: kmsPaths.awsKeys },
    { type: 'link', text: CUSTOMER_KEYS_TITLE, href: kmsPaths.customerKeys },
  ],
  routes: [
    {
      path: kmsPaths.customerKeys,
      component: CustomerManagedKeysPage,
      pageTitle: () => CUSTOMER_KEYS_TITLE,
      breadcrumbs: () => [CUSTOMER_KEYS_BREADCRUMB],
    },
    {
      path: kmsPaths.createKey,
      component: CreateKeyPage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [
        CUSTOMER_KEYS_BREADCRUMB,
        { text: CREATE_TITLE, href: kmsPaths.createKey },
      ],
      closesNavigation: true,
    },
    {
      path: kmsPaths.customerKeyPattern,
      component: KeyPage,
      pageTitle: keyPageTitle('CUSTOMER'),
      breadcrumbs: (params) => [
        CUSTOMER_KEYS_BREADCRUMB,
        { text: `Key ID: ${keyIdOf(params)}`, href: kmsPaths.customerKey(keyIdOf(params)) },
      ],
    },
    {
      path: kmsPaths.awsKeys,
      component: AwsManagedKeysPage,
      pageTitle: () => AWS_KEYS_TITLE,
      breadcrumbs: () => [AWS_KEYS_BREADCRUMB],
    },
    {
      path: kmsPaths.awsKeyPattern,
      component: KeyPage,
      pageTitle: keyPageTitle('AWS'),
      breadcrumbs: (params) => [
        AWS_KEYS_BREADCRUMB,
        { text: `Key ID: ${keyIdOf(params)}`, href: kmsPaths.awsKey(keyIdOf(params)) },
      ],
    },
  ],
};
