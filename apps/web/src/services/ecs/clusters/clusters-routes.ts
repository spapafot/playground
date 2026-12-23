import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ecsPaths } from '../ecs-paths';

const ClustersListPage = lazy(async () => ({
  default: (await import('./ClustersListPage')).ClustersListPage,
}));
const CreateClusterPage = lazy(async () => ({
  default: (await import('./CreateClusterPage')).CreateClusterPage,
}));
const ClusterPage = lazy(async () => ({
  default: (await import('./ClusterPage')).ClusterPage,
}));
const UpdateClusterPage = lazy(async () => ({
  default: (await import('./UpdateClusterPage')).UpdateClusterPage,
}));
const CreateServicePage = lazy(async () => ({
  default: (await import('../services/CreateServicePage')).CreateServicePage,
}));
const ServicePage = lazy(async () => ({
  default: (await import('../services/ServicePage')).ServicePage,
}));
const UpdateServicePage = lazy(async () => ({
  default: (await import('../services/UpdateServicePage')).UpdateServicePage,
}));
const RunTaskPage = lazy(async () => ({
  default: (await import('../tasks/RunTaskPage')).RunTaskPage,
}));
const CreateScheduledTaskPage = lazy(async () => ({
  default: (await import('../scheduled-tasks/CreateScheduledTaskPage')).CreateScheduledTaskPage,
}));
const EditScheduledTaskPage = lazy(async () => ({
  default: (await import('../scheduled-tasks/EditScheduledTaskPage')).EditScheduledTaskPage,
}));
const TaskPage = lazy(async () => ({
  default: (await import('../tasks/TaskPage')).TaskPage,
}));

const CLUSTERS_TITLE = 'Clusters';
const CREATE_CLUSTER_TITLE = 'Create cluster';
const UPDATE_CLUSTER_TITLE = 'Update cluster';
const CREATE_SERVICE_TITLE = 'Create service';
const UPDATE_SERVICE_TITLE = 'Update service';
const RUN_TASK_TITLE = 'Run task';
const CREATE_SCHEDULED_TASK_TITLE = 'Create scheduled task';
const EDIT_SCHEDULED_TASK_TITLE = 'Edit scheduled task';
const CLUSTERS_BREADCRUMB: Breadcrumb = { text: CLUSTERS_TITLE, href: ecsPaths.clusters };

function clusterOf(params: RouteParams): string {
  return params.cluster ?? '';
}

function serviceOf(params: RouteParams): string {
  return params.service ?? '';
}

function clusterBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const cluster = clusterOf(params);
  return [CLUSTERS_BREADCRUMB, { text: cluster, href: ecsPaths.cluster(cluster) }];
}

function serviceBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const cluster = clusterOf(params);
  return [
    ...clusterBreadcrumbs(params),
    { text: 'Services', href: ecsPaths.cluster(cluster, 'services') },
    { text: serviceOf(params), href: ecsPaths.service(cluster, serviceOf(params)) },
  ];
}

function scheduledTaskBreadcrumbs(params: RouteParams): Breadcrumb[] {
  return [
    ...clusterBreadcrumbs(params),
    { text: 'Scheduled tasks', href: ecsPaths.cluster(clusterOf(params), 'scheduled-tasks') },
  ];
}

// Clusters, and the services and tasks inside them. Static segments come before parameters. The
// forms keep the side navigation open, as the captured Create cluster does.
export const clustersRoutes: ServiceRoute[] = [
  {
    path: ecsPaths.clusters,
    component: ClustersListPage,
    pageTitle: () => CLUSTERS_TITLE,
    breadcrumbs: () => [CLUSTERS_BREADCRUMB],
  },
  {
    // Captured: the root crumb, then "Create cluster", with no "Clusters" in between
    path: ecsPaths.createCluster,
    component: CreateClusterPage,
    pageTitle: () => CREATE_CLUSTER_TITLE,
    breadcrumbs: () => [{ text: CREATE_CLUSTER_TITLE, href: ecsPaths.createCluster }],
  },
  {
    path: ecsPaths.clusterPattern,
    component: ClusterPage,
    pageTitle: clusterOf,
    breadcrumbs: clusterBreadcrumbs,
  },
  {
    path: ecsPaths.updateClusterPattern,
    component: UpdateClusterPage,
    pageTitle: () => UPDATE_CLUSTER_TITLE,
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: UPDATE_CLUSTER_TITLE, href: ecsPaths.updateCluster(clusterOf(params)) },
    ],
  },
  {
    path: ecsPaths.createServicePattern,
    component: CreateServicePage,
    pageTitle: () => CREATE_SERVICE_TITLE,
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: CREATE_SERVICE_TITLE, href: ecsPaths.createService(clusterOf(params)) },
    ],
  },
  {
    path: ecsPaths.servicePattern,
    component: ServicePage,
    pageTitle: serviceOf,
    breadcrumbs: serviceBreadcrumbs,
  },
  {
    path: ecsPaths.updateServicePattern,
    component: UpdateServicePage,
    pageTitle: () => UPDATE_SERVICE_TITLE,
    breadcrumbs: (params) => [
      ...serviceBreadcrumbs(params),
      {
        text: UPDATE_SERVICE_TITLE,
        href: ecsPaths.updateService(clusterOf(params), serviceOf(params)),
      },
    ],
  },
  {
    path: ecsPaths.runTaskPattern,
    component: RunTaskPage,
    pageTitle: () => RUN_TASK_TITLE,
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: RUN_TASK_TITLE, href: ecsPaths.runTask(clusterOf(params)) },
    ],
  },
  {
    path: ecsPaths.createScheduledTaskPattern,
    component: CreateScheduledTaskPage,
    pageTitle: () => CREATE_SCHEDULED_TASK_TITLE,
    breadcrumbs: (params) => [
      ...scheduledTaskBreadcrumbs(params),
      { text: CREATE_SCHEDULED_TASK_TITLE, href: ecsPaths.createScheduledTask(clusterOf(params)) },
    ],
  },
  {
    path: ecsPaths.editScheduledTaskPattern,
    component: EditScheduledTaskPage,
    pageTitle: () => EDIT_SCHEDULED_TASK_TITLE,
    breadcrumbs: (params) => [
      ...scheduledTaskBreadcrumbs(params),
      {
        text: EDIT_SCHEDULED_TASK_TITLE,
        href: ecsPaths.editScheduledTask(clusterOf(params), params.rule ?? ''),
      },
    ],
  },
  {
    path: ecsPaths.taskPattern,
    component: TaskPage,
    pageTitle: (params) => params.task ?? '',
    breadcrumbs: (params) => [
      ...clusterBreadcrumbs(params),
      { text: 'Tasks', href: ecsPaths.cluster(clusterOf(params), 'tasks') },
      { text: params.task ?? '', href: ecsPaths.task(clusterOf(params), params.task ?? '') },
    ],
  },
];
