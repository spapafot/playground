import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const SnapshotListPage = lazy(async () => ({
  default: (await import('./SnapshotListPage')).SnapshotListPage,
}));
const CreateSnapshotPage = lazy(async () => ({
  default: (await import('./CreateSnapshotPage')).CreateSnapshotPage,
}));
const SnapshotDetailPage = lazy(async () => ({
  default: (await import('./SnapshotDetailPage')).SnapshotDetailPage,
}));
const CopySnapshotPage = lazy(async () => ({
  default: (await import('./CopySnapshotPage')).CopySnapshotPage,
}));

const COPY_SNAPSHOT_PATTERN = `${ec2Paths.snapshotPattern}/copy`;

/** Query parameters of Create snapshot; volumeId preselects the volume. */
export const CREATE_SNAPSHOT_SEARCH_PARAMS = { volumeId: 'volumeId' } as const;

export function createSnapshotPath(options: { volumeId?: string } = {}): string {
  return options.volumeId
    ? `${ec2Paths.createSnapshot}?${CREATE_SNAPSHOT_SEARCH_PARAMS.volumeId}=${encodeURIComponent(options.volumeId)}`
    : ec2Paths.createSnapshot;
}

export function copySnapshotPath(snapshotId: string): string {
  return `${ec2Paths.snapshot(snapshotId)}/copy`;
}

const SNAPSHOTS_BREADCRUMB: Breadcrumb = { text: 'Snapshots', href: ec2Paths.snapshots };

function snapshotIdOf(params: RouteParams): string {
  return params.snapshotId ?? '';
}

function snapshotBreadcrumb(params: RouteParams): Breadcrumb {
  return { text: snapshotIdOf(params), href: ec2Paths.snapshot(snapshotIdOf(params)) };
}

// Static segments such as "create" come before the routes with a parameter.
export const snapshotsRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.snapshots,
    component: SnapshotListPage,
    pageTitle: () => 'Snapshots',
    breadcrumbs: () => [SNAPSHOTS_BREADCRUMB],
  },
  {
    path: ec2Paths.createSnapshot,
    component: CreateSnapshotPage,
    pageTitle: () => 'Create snapshot',
    breadcrumbs: () => [
      SNAPSHOTS_BREADCRUMB,
      { text: 'Create snapshot', href: ec2Paths.createSnapshot },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.snapshotPattern,
    component: SnapshotDetailPage,
    pageTitle: snapshotIdOf,
    breadcrumbs: (params) => [SNAPSHOTS_BREADCRUMB, snapshotBreadcrumb(params)],
  },
  {
    path: COPY_SNAPSHOT_PATTERN,
    component: CopySnapshotPage,
    pageTitle: () => 'Copy snapshot',
    breadcrumbs: (params) => [
      SNAPSHOTS_BREADCRUMB,
      snapshotBreadcrumb(params),
      { text: 'Copy snapshot', href: copySnapshotPath(snapshotIdOf(params)) },
    ],
    closesNavigation: true,
  },
];
