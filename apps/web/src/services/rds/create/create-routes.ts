import { lazy } from 'react';

import { rdsPaths } from '../rds-paths';
import { crumb, id } from '../rds-route-helpers';
import type { ServiceRoute } from '../../types';

const CreateDatabasePage = lazy(async () => ({
  default: (await import('./CreateDatabasePage')).CreateDatabasePage,
}));
const ModifyInstancePage = lazy(async () => ({
  default: (await import('./ModifyInstancePage')).ModifyInstancePage,
}));
const ModifyClusterPage = lazy(async () => ({
  default: (await import('./ModifyClusterPage')).ModifyClusterPage,
}));
const CreateReadReplicaPage = lazy(async () => ({
  default: (await import('./CreateReadReplicaPage')).CreateReadReplicaPage,
}));
const AddReaderPage = lazy(async () => ({
  default: (await import('./AddReaderPage')).AddReaderPage,
}));
const RestoreInstancePointInTimePage = lazy(async () => ({
  default: (await import('./RestoreInstancePointInTimePage')).RestoreInstancePointInTimePage,
}));
const RestoreClusterPointInTimePage = lazy(async () => ({
  default: (await import('./RestoreClusterPointInTimePage')).RestoreClusterPointInTimePage,
}));
const RestoreInstanceSnapshotPage = lazy(async () => ({
  default: (await import('./RestoreInstanceSnapshotPage')).RestoreInstanceSnapshotPage,
}));
const RestoreClusterSnapshotPage = lazy(async () => ({
  default: (await import('./RestoreClusterSnapshotPage')).RestoreClusterSnapshotPage,
}));

const DATABASES = crumb('Databases', rdsPaths.databases);
const SNAPSHOTS = crumb('Snapshots', rdsPaths.snapshots);

/** The create area's pages; static segments before params within each list. */
export const createRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.createDatabase,
    component: CreateDatabasePage,
    pageTitle: () => 'Create database',
    breadcrumbs: () => [DATABASES, crumb('Create database', rdsPaths.createDatabase)],
    closesNavigation: true,
  },
  {
    path: rdsPaths.modifyInstancePattern,
    component: ModifyInstancePage,
    pageTitle: () => 'Modify DB instance',
    breadcrumbs: (params) => [
      DATABASES,
      crumb(id(params), rdsPaths.instance(id(params))),
      crumb('Modify', rdsPaths.modifyDatabase('instance', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.modifyClusterPattern,
    component: ModifyClusterPage,
    pageTitle: () => 'Modify DB cluster',
    breadcrumbs: (params) => [
      DATABASES,
      crumb(id(params), rdsPaths.cluster(id(params))),
      crumb('Modify', rdsPaths.modifyDatabase('cluster', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.readReplicaPattern,
    component: CreateReadReplicaPage,
    pageTitle: () => 'Create read replica',
    breadcrumbs: (params) => [
      DATABASES,
      crumb(id(params), rdsPaths.instance(id(params))),
      crumb('Create read replica', rdsPaths.readReplica(id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.addReaderPattern,
    component: AddReaderPage,
    pageTitle: () => 'Add reader',
    breadcrumbs: (params) => [
      DATABASES,
      crumb(id(params), rdsPaths.cluster(id(params))),
      crumb('Add reader', rdsPaths.addReader(id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.restoreInstancePointInTimePattern,
    component: RestoreInstancePointInTimePage,
    pageTitle: () => 'Restore to point in time',
    breadcrumbs: (params) => [
      DATABASES,
      crumb(id(params), rdsPaths.instance(id(params))),
      crumb('Restore to point in time', rdsPaths.restorePointInTime('instance', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.restoreClusterPointInTimePattern,
    component: RestoreClusterPointInTimePage,
    pageTitle: () => 'Restore to point in time',
    breadcrumbs: (params) => [
      DATABASES,
      crumb(id(params), rdsPaths.cluster(id(params))),
      crumb('Restore to point in time', rdsPaths.restorePointInTime('cluster', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.restoreInstanceSnapshotPattern,
    component: RestoreInstanceSnapshotPage,
    pageTitle: () => 'Restore snapshot',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('instance', id(params))),
      crumb('Restore snapshot', rdsPaths.restoreSnapshot('instance', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.restoreClusterSnapshotPattern,
    component: RestoreClusterSnapshotPage,
    pageTitle: () => 'Restore snapshot',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('cluster', id(params))),
      crumb('Restore snapshot', rdsPaths.restoreSnapshot('cluster', id(params))),
    ],
    closesNavigation: true,
  },
];
