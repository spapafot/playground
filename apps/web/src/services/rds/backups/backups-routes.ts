import { lazy } from 'react';

import { rdsPaths } from '../rds-paths';
import { crumb, id } from '../rds-route-helpers';
import type { ServiceRoute } from '../../types';

const SnapshotsPage = lazy(async () => ({
  default: (await import('./SnapshotsPage')).SnapshotsPage,
}));
const TakeSnapshotPage = lazy(async () => ({
  default: (await import('./TakeSnapshotPage')).TakeSnapshotPage,
}));
const InstanceSnapshotDetailsPage = lazy(async () => ({
  default: (await import('./InstanceSnapshotDetailsPage')).InstanceSnapshotDetailsPage,
}));
const ClusterSnapshotDetailsPage = lazy(async () => ({
  default: (await import('./ClusterSnapshotDetailsPage')).ClusterSnapshotDetailsPage,
}));
const CopyInstanceSnapshotPage = lazy(async () => ({
  default: (await import('./CopyInstanceSnapshotPage')).CopyInstanceSnapshotPage,
}));
const CopyClusterSnapshotPage = lazy(async () => ({
  default: (await import('./CopyClusterSnapshotPage')).CopyClusterSnapshotPage,
}));
const MigrateSnapshotPage = lazy(async () => ({
  default: (await import('./MigrateSnapshotPage')).MigrateSnapshotPage,
}));
const UpgradeSnapshotPage = lazy(async () => ({
  default: (await import('./UpgradeSnapshotPage')).UpgradeSnapshotPage,
}));
const ExportInstanceSnapshotPage = lazy(async () => ({
  default: (await import('./ExportInstanceSnapshotPage')).ExportInstanceSnapshotPage,
}));
const ExportClusterSnapshotPage = lazy(async () => ({
  default: (await import('./ExportClusterSnapshotPage')).ExportClusterSnapshotPage,
}));
const ExportsPage = lazy(async () => ({ default: (await import('./ExportsPage')).ExportsPage }));
const AutomatedBackupsPage = lazy(async () => ({
  default: (await import('./AutomatedBackupsPage')).AutomatedBackupsPage,
}));

const SNAPSHOTS = crumb('Snapshots', rdsPaths.snapshots);

/** The backups area's pages; static segments before params within each list. */
export const backupsRoutes: ServiceRoute[] = [
  {
    path: rdsPaths.snapshots,
    component: SnapshotsPage,
    pageTitle: () => 'Snapshots',
    breadcrumbs: () => [SNAPSHOTS],
  },
  {
    path: rdsPaths.takeSnapshot,
    component: TakeSnapshotPage,
    pageTitle: () => 'Take DB Snapshots',
    breadcrumbs: () => [SNAPSHOTS, crumb('Take snapshot', rdsPaths.takeSnapshot)],
    closesNavigation: true,
  },
  {
    path: rdsPaths.instanceSnapshotPattern,
    component: InstanceSnapshotDetailsPage,
    pageTitle: (params) => `${id(params)} | Snapshots`,
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('instance', id(params))),
    ],
  },
  {
    path: rdsPaths.clusterSnapshotPattern,
    component: ClusterSnapshotDetailsPage,
    pageTitle: (params) => `${id(params)} | Snapshots`,
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('cluster', id(params))),
    ],
  },
  {
    path: rdsPaths.copyInstanceSnapshotPattern,
    component: CopyInstanceSnapshotPage,
    pageTitle: () => 'Copy snapshot',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('instance', id(params))),
      crumb('Copy snapshot', rdsPaths.copySnapshot('instance', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.copyClusterSnapshotPattern,
    component: CopyClusterSnapshotPage,
    pageTitle: () => 'Copy snapshot',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('cluster', id(params))),
      crumb('Copy snapshot', rdsPaths.copySnapshot('cluster', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.migrateSnapshotPattern,
    component: MigrateSnapshotPage,
    pageTitle: () => 'Migrate database',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('instance', id(params))),
      crumb('Migrate database', rdsPaths.migrateSnapshot(id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.upgradeSnapshotPattern,
    component: UpgradeSnapshotPage,
    pageTitle: () => 'Upgrade snapshot',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('instance', id(params))),
      crumb('Upgrade snapshot', rdsPaths.upgradeSnapshot(id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.exportInstanceSnapshotPattern,
    component: ExportInstanceSnapshotPage,
    pageTitle: () => 'Export to Amazon S3',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('instance', id(params))),
      crumb('Export to Amazon S3', rdsPaths.exportSnapshot('instance', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.exportClusterSnapshotPattern,
    component: ExportClusterSnapshotPage,
    pageTitle: () => 'Export to Amazon S3',
    breadcrumbs: (params) => [
      SNAPSHOTS,
      crumb(id(params), rdsPaths.snapshot('cluster', id(params))),
      crumb('Export to Amazon S3', rdsPaths.exportSnapshot('cluster', id(params))),
    ],
    closesNavigation: true,
  },
  {
    path: rdsPaths.exports,
    component: ExportsPage,
    pageTitle: () => 'Exports in Amazon S3',
    breadcrumbs: () => [crumb('Exports In Amazon S3', rdsPaths.exports)],
  },
  {
    path: rdsPaths.automatedBackups,
    component: AutomatedBackupsPage,
    pageTitle: () => 'Automated Backup List',
    breadcrumbs: () => [crumb('Automated backups', rdsPaths.automatedBackups)],
  },
];
