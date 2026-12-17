import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { eventbridgePaths } from '../eventbridge-paths';

const PipesPage = lazy(async () => ({ default: (await import('./PipesPage')).PipesPage }));
const CreatePipePage = lazy(async () => ({
  default: (await import('./CreatePipePage')).CreatePipePage,
}));
const PipePage = lazy(async () => ({ default: (await import('./PipePage')).PipePage }));
const EditPipePage = lazy(async () => ({
  default: (await import('./EditPipePage')).EditPipePage,
}));

const PIPES_BREADCRUMB: Breadcrumb = { text: 'Pipes', href: eventbridgePaths.pipes };

function pipeBreadcrumbs({ name = '' }: RouteParams): Breadcrumb[] {
  return [PIPES_BREADCRUMB, { text: name, href: eventbridgePaths.pipe(name) }];
}

export const pipeRoutes: ServiceRoute[] = [
  {
    path: eventbridgePaths.pipes,
    component: PipesPage,
    pageTitle: () => 'Pipes',
    breadcrumbs: () => [PIPES_BREADCRUMB],
  },
  {
    path: eventbridgePaths.createPipe,
    component: CreatePipePage,
    pageTitle: () => 'Create pipe',
    breadcrumbs: () => [
      PIPES_BREADCRUMB,
      { text: 'Create pipe', href: eventbridgePaths.createPipe },
    ],
    closesNavigation: true,
  },
  {
    path: eventbridgePaths.pipePattern,
    component: PipePage,
    pageTitle: () => 'Pipe details',
    breadcrumbs: pipeBreadcrumbs,
  },
  {
    path: eventbridgePaths.editPipePattern,
    component: EditPipePage,
    pageTitle: () => 'Edit pipe',
    breadcrumbs: (params) => [
      ...pipeBreadcrumbs(params),
      { text: 'Edit pipe', href: eventbridgePaths.editPipe(params.name ?? '') },
    ],
    closesNavigation: true,
  },
];
