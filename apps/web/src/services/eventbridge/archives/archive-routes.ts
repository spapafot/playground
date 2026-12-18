import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { eventbridgePaths } from '../eventbridge-paths';

const ArchivesPage = lazy(async () => ({
  default: (await import('./ArchivesPage')).ArchivesPage,
}));
const CreateArchivePage = lazy(async () => ({
  default: (await import('./CreateArchivePage')).CreateArchivePage,
}));
const ArchivePage = lazy(async () => ({ default: (await import('./ArchivePage')).ArchivePage }));
const EditArchivePage = lazy(async () => ({
  default: (await import('./EditArchivePage')).EditArchivePage,
}));
const StartReplayPage = lazy(async () => ({
  default: (await import('./StartReplayPage')).StartReplayPage,
}));
const ReplayPage = lazy(async () => ({ default: (await import('./ReplayPage')).ReplayPage }));

const ARCHIVES_BREADCRUMB: Breadcrumb = { text: 'Archives', href: eventbridgePaths.archives };
const REPLAYS_BREADCRUMB: Breadcrumb = { text: 'Replays', href: eventbridgePaths.replays };

function archiveBreadcrumbs({ name = '' }: RouteParams): Breadcrumb[] {
  return [ARCHIVES_BREADCRUMB, { text: name, href: eventbridgePaths.archive(name) }];
}

// The fixed paths come before the :name patterns that would also match them
export const archiveRoutes: ServiceRoute[] = [
  {
    path: eventbridgePaths.archives,
    component: ArchivesPage,
    pageTitle: () => 'Archives',
    breadcrumbs: () => [ARCHIVES_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createArchivePattern,
    component: CreateArchivePage,
    pageTitle: () => 'Create archive',
    breadcrumbs: () => [
      ARCHIVES_BREADCRUMB,
      { text: 'Create archive', href: eventbridgePaths.createArchive() },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.archivePattern,
    component: ArchivePage,
    pageTitle: () => 'Archive details',
    breadcrumbs: archiveBreadcrumbs,
  },
  {
    path: eventbridgePaths.editArchivePattern,
    component: EditArchivePage,
    pageTitle: () => 'Edit archive',
    breadcrumbs: (params) => [
      ...archiveBreadcrumbs(params),
      { text: 'Edit archive', href: eventbridgePaths.editArchive(params.name ?? '') },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.startReplayPattern,
    component: StartReplayPage,
    pageTitle: () => 'Start new replay',
    breadcrumbs: () => [
      REPLAYS_BREADCRUMB,
      { text: 'Start new replay', href: eventbridgePaths.startReplay() },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.replayPattern,
    component: ReplayPage,
    pageTitle: () => 'Replay details',
    breadcrumbs: ({ name = '' }) => [
      REPLAYS_BREADCRUMB,
      { text: name, href: eventbridgePaths.replay(name) },
    ],
  },
];
