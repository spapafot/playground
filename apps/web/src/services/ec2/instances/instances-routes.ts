import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { ec2Paths } from '../ec2-paths';

const InstanceListPage = lazy(async () => ({
  default: (await import('./InstanceListPage')).InstanceListPage,
}));
const InstanceDetailPage = lazy(async () => ({
  default: (await import('./InstanceDetailPage')).InstanceDetailPage,
}));
const ManageAlarmsPage = lazy(async () => ({
  default: (await import('./alarms/ManageAlarmsPage')).ManageAlarmsPage,
}));
const CreateImagePage = lazy(async () => ({
  default: (await import('../images/CreateImagePage')).CreateImagePage,
}));

const INSTANCES_BREADCRUMB: Breadcrumb = { text: 'Instances', href: ec2Paths.instances };

function instanceIdOf(params: RouteParams): string {
  return params.instanceId ?? '';
}

export const instancesRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.instances,
    component: InstanceListPage,
    pageTitle: () => 'Instances',
    breadcrumbs: () => [INSTANCES_BREADCRUMB],
  },
  {
    path: ec2Paths.instancePattern,
    component: InstanceDetailPage,
    pageTitle: () => 'Instance details',
    breadcrumbs: (params) => [
      INSTANCES_BREADCRUMB,
      { text: instanceIdOf(params), href: ec2Paths.instance(instanceIdOf(params)) },
    ],
  },
  {
    path: ec2Paths.manageInstanceAlarmsPattern,
    component: ManageAlarmsPage,
    pageTitle: () => 'Manage CloudWatch alarms',
    breadcrumbs: (params) => [
      INSTANCES_BREADCRUMB,
      { text: instanceIdOf(params), href: ec2Paths.instance(instanceIdOf(params)) },
      {
        text: 'Manage CloudWatch alarms',
        href: ec2Paths.manageInstanceAlarms(instanceIdOf(params)),
      },
    ],
    closesNavigation: true,
  },
  {
    path: ec2Paths.createImagePattern,
    component: CreateImagePage,
    pageTitle: () => 'Create image',
    breadcrumbs: (params) => [
      INSTANCES_BREADCRUMB,
      { text: instanceIdOf(params), href: ec2Paths.instance(instanceIdOf(params)) },
      { text: 'Create image', href: ec2Paths.createImage(instanceIdOf(params)) },
    ],
    closesNavigation: true,
  },
];
