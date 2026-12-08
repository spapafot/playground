import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ecsPaths } from '../ecs-paths';

const NotBuiltPage = lazy(async () => ({
  default: (await import('../NotBuiltPage')).NotBuiltPage,
}));

const CLUSTERS_TITLE = 'Clusters';
const CREATE_CLUSTER_TITLE = 'Create cluster';
const CREATE_SERVICE_TITLE = 'Create';
const RUN_TASK_TITLE = 'Run task';
const CLUSTERS_BREADCRUMB: Breadcrumb = { text: CLUSTERS_TITLE, href: ecsPaths.clusters };

function clusterOf(params: RouteParams): string {
  return params.cluster ?? '';
}

function clusterBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const cluster = clusterOf(params);
  return [CLUSTERS_BREADCRUMB, { text: cluster, href: ecsPaths.cluster(cluster) }];
}

// Clusters, and the services and tasks inside them. Static segments come before parameters.
export const clustersRoutes: ServiceRoute[] = [
  {
    path: ecsPaths.clusters,
    component: NotBuiltPage,
    pageTitle: () => CLUSTERS_TITLE,
    breadcrumbs: () => [CLUSTERS_BREADCRUMB],
  },
  {
    path: ecsPaths.createCluster,
    component: NotBuiltPage,
    pageTitle: () => CREATE_CLUSTER_TITLE,
    breadcrumbs: () => [
      CLUSTERS_BREADCRUMB,
      { text: CREATE_CLUSTER_TITLE, href: ecsPaths.createCluster },
    ],
    closesNavigation: true,
  },
  {
    path: ecsPaths.clusterPattern,
    component: NotBuiltPage,
    pageTitle: clusterOf,
    breadcrumbs: clusterBreadcrumbs,
  },
  {
    path: ecsPaths.createServicePattern,
    component: NotBuiltPage,
    pageTitle: () => CREATE_SERVICE_TITLE,
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: CREATE_SERVICE_TITLE, href: ecsPaths.createService(clusterOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: ecsPaths.servicePattern,
    component: NotBuiltPage,
    pageTitle: (params) => params.service ?? '',
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      {
        text: params.service ?? '',
        href: ecsPaths.service(clusterOf(params), params.service ?? ''),
      },
    ],
  },
  {
    path: ecsPaths.runTaskPattern,
    component: NotBuiltPage,
    pageTitle: () => RUN_TASK_TITLE,
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: RUN_TASK_TITLE, href: ecsPaths.runTask(clusterOf(params)) },
    ],
    closesNavigation: true,
  },
  {
    path: ecsPaths.taskPattern,
    component: NotBuiltPage,
    pageTitle: (params) => params.task ?? '',
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: params.task ?? '', href: ecsPaths.task(clusterOf(params), params.task ?? '') },
    ],
  },
];
