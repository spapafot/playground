import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb } from '../lightsail-route-helpers';

const SnapshotsPage = lazy(async () => ({
  default: (await import('./SnapshotsPage')).SnapshotsPage,
}));
const ExportsPage = lazy(async () => ({
  default: (await import('./ExportsPage')).ExportsPage,
}));

/** Snapshots and exports. Static segments ("create") before ":name". */
export const snapshotsRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.snapshots,
    component: SnapshotsPage,
    pageTitle: () => 'Snapshots',
    breadcrumbs: () => [crumb('Snapshots', lightsailPaths.snapshots)],
  },
  {
    path: lightsailPaths.exports,
    component: ExportsPage,
    pageTitle: () => 'Exports',
    breadcrumbs: () => [crumb('Exports', lightsailPaths.exports)],
  },
];
