import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb, name } from '../lightsail-route-helpers';

const ContainerServicesPage = lazy(async () => ({
  default: (await import('./ContainerServicesPage')).ContainerServicesPage,
}));
const CreateContainerServicePage = lazy(async () => ({
  default: (await import('./CreateContainerServicePage')).CreateContainerServicePage,
}));
const ContainerServicePage = lazy(async () => ({
  default: (await import('./ContainerServicePage')).ContainerServicePage,
}));

const CONTAINERS = crumb('Containers', lightsailPaths.containers);

/** Container services, the create form and the service page. Static segments ("create") before ":name". */
export const containersRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.containers,
    component: ContainerServicesPage,
    pageTitle: () => 'Containers',
    breadcrumbs: () => [CONTAINERS],
  },
  {
    path: lightsailPaths.createContainerService,
    component: CreateContainerServicePage,
    pageTitle: () => 'Create a container service',
    breadcrumbs: () => [
      CONTAINERS,
      crumb('Create a container service', lightsailPaths.createContainerService),
    ],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.containerServicePattern,
    component: ContainerServicePage,
    pageTitle: (params) => `${name(params)} | Containers`,
    breadcrumbs: (params) => [
      CONTAINERS,
      crumb(name(params), lightsailPaths.containerService(name(params))),
    ],
  },
];
