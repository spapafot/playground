import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const VolumeListPage = lazy(async () => ({
  default: (await import('./VolumeListPage')).VolumeListPage,
}));
const CreateVolumePage = lazy(async () => ({
  default: (await import('./CreateVolumePage')).CreateVolumePage,
}));
const AttachVolumePage = lazy(async () => ({
  default: (await import('./AttachVolumePage')).AttachVolumePage,
}));
const VolumeDetailPage = lazy(async () => ({
  default: (await import('./VolumeDetailPage')).VolumeDetailPage,
}));
const ModifyVolumePage = lazy(async () => ({
  default: (await import('./ModifyVolumePage')).ModifyVolumePage,
}));

const ATTACH_VOLUME_PATH = `${ec2Paths.volumes}/attach`;
const CopyVolumePage = lazy(async () => ({
  default: (await import('./CopyVolumePage')).CopyVolumePage,
}));

const MODIFY_VOLUME_PATTERN = `${ec2Paths.volumePattern}/modify`;
const COPY_VOLUME_PATTERN = `${ec2Paths.volumePattern}/copy`;

/** Query parameters of Create volume; snapshotId preselects the snapshot. */
export const CREATE_VOLUME_SEARCH_PARAMS = { snapshotId: 'snapshotId' } as const;

export function createVolumePath(options: { snapshotId?: string } = {}): string {
  return options.snapshotId
    ? `${ec2Paths.createVolume}?${CREATE_VOLUME_SEARCH_PARAMS.snapshotId}=${encodeURIComponent(options.snapshotId)}`
    : ec2Paths.createVolume;
}

/** Query parameters of Attach volume; each one preselects its field. */
export const ATTACH_VOLUME_SEARCH_PARAMS = {
  volumeId: 'volumeId',
  instanceId: 'instanceId',
} as const;

/**
 * Attach volume, with the volume and/or the instance preselected. The instance Actions menu
 * links here with { instanceId }.
 */
export function attachVolumePath(options: { volumeId?: string; instanceId?: string } = {}): string {
  const search = new URLSearchParams();
  if (options.volumeId) search.set(ATTACH_VOLUME_SEARCH_PARAMS.volumeId, options.volumeId);
  if (options.instanceId) search.set(ATTACH_VOLUME_SEARCH_PARAMS.instanceId, options.instanceId);
  const text = search.toString();
  return text ? `${ATTACH_VOLUME_PATH}?${text}` : ATTACH_VOLUME_PATH;
}

export function copyVolumePath(volumeId: string): string {
  return `${ec2Paths.volume(volumeId)}/copy`;
}

export function modifyVolumePath(volumeId: string): string {
  return `${ec2Paths.volume(volumeId)}/modify`;
}

const VOLUMES_BREADCRUMB: Breadcrumb = { text: 'Volumes', href: ec2Paths.volumes };

function volumeIdOf(params: RouteParams): string {
  return params.volumeId ?? '';
}

function volumeBreadcrumb(params: RouteParams): Breadcrumb {
  return { text: volumeIdOf(params), href: ec2Paths.volume(volumeIdOf(params)) };
}

// Static segments such as "create" and "attach" come before the routes with a parameter.
export const volumesRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.volumes,
    component: VolumeListPage,
    pageTitle: () => 'Volumes',
    breadcrumbs: () => [VOLUMES_BREADCRUMB],
  },
  {
    path: ec2Paths.createVolume,
    component: CreateVolumePage,
    pageTitle: () => 'Create volume',
    breadcrumbs: () => [VOLUMES_BREADCRUMB, { text: 'Create volume', href: ec2Paths.createVolume }],
    closesNavigation: true,
  },
  {
    path: ATTACH_VOLUME_PATH,
    component: AttachVolumePage,
    pageTitle: () => 'Attach volume',
    breadcrumbs: () => [VOLUMES_BREADCRUMB, { text: 'Attach volume', href: ATTACH_VOLUME_PATH }],
    closesNavigation: true,
  },
  {
    path: ec2Paths.volumePattern,
    component: VolumeDetailPage,
    pageTitle: volumeIdOf,
    breadcrumbs: (params) => [VOLUMES_BREADCRUMB, volumeBreadcrumb(params)],
  },
  {
    path: MODIFY_VOLUME_PATTERN,
    component: ModifyVolumePage,
    pageTitle: () => 'Modify volume',
    breadcrumbs: (params) => [
      VOLUMES_BREADCRUMB,
      volumeBreadcrumb(params),
      { text: 'Modify volume', href: modifyVolumePath(volumeIdOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: COPY_VOLUME_PATTERN,
    component: CopyVolumePage,
    pageTitle: () => 'Copy volume',
    breadcrumbs: (params) => [
      VOLUMES_BREADCRUMB,
      volumeBreadcrumb(params),
      { text: 'Copy volume', href: copyVolumePath(volumeIdOf(params)) },
    ],
    closesNavigation: true,
  },
];
