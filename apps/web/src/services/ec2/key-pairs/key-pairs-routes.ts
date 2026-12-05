import { lazy } from 'react';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const KeyPairListPage = lazy(async () => ({
  default: (await import('./KeyPairListPage')).KeyPairListPage,
}));
const CreateKeyPairPage = lazy(async () => ({
  default: (await import('./CreateKeyPairPage')).CreateKeyPairPage,
}));
const ImportKeyPairPage = lazy(async () => ({
  default: (await import('./ImportKeyPairPage')).ImportKeyPairPage,
}));

const KEY_PAIRS_BREADCRUMB: Breadcrumb = { text: 'Key pairs', href: ec2Paths.keyPairs };

// Static segments such as "create" come before the routes with a parameter.
export const keyPairsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.keyPairs,
    component: KeyPairListPage,
    pageTitle: () => 'Key pairs',
    breadcrumbs: () => [KEY_PAIRS_BREADCRUMB],
  },
  {
    path: ec2Paths.createKeyPair,
    component: CreateKeyPairPage,
    pageTitle: () => 'Create key pair',
    breadcrumbs: () => [
      KEY_PAIRS_BREADCRUMB,
      { text: 'Create key pair', href: ec2Paths.createKeyPair },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.importKeyPair,
    component: ImportKeyPairPage,
    pageTitle: () => 'Import key pair',
    breadcrumbs: () => [
      KEY_PAIRS_BREADCRUMB,
      { text: 'Import key pair', href: ec2Paths.importKeyPair },
    ],
    closesNavigation: true,
  },
];
