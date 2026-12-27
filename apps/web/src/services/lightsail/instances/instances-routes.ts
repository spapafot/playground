import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb, name } from '../lightsail-route-helpers';

const InstancesPage = lazy(async () => ({
  default: (await import('./InstancesPage')).InstancesPage,
}));
const CreateInstancePage = lazy(async () => ({
  default: (await import('./create/CreateInstancePage')).CreateInstancePage,
}));
const InstancePage = lazy(async () => ({
  default: (await import('./instance/InstancePage')).InstancePage,
}));
const ChangeNetworkingTypePage = lazy(async () => ({
  default: (await import('./instance/ChangeNetworkingTypePage')).ChangeNetworkingTypePage,
}));
const SshKeysPage = lazy(async () => ({
  default: (await import('./key-pairs/SshKeysPage')).SshKeysPage,
}));

const INSTANCES = crumb('Instances', lightsailPaths.instances);

/** Instances, the create form, the instance page and SSH keys. Static segments ("create") before ":name". */
export const instancesRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.instances,
    component: InstancesPage,
    pageTitle: () => 'Instances',
    breadcrumbs: () => [INSTANCES],
  },
  {
    path: lightsailPaths.createInstance,
    component: CreateInstancePage,
    pageTitle: () => 'Create an instance',
    breadcrumbs: () => [INSTANCES, crumb('Create an instance', lightsailPaths.createInstance)],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.sshKeys,
    component: SshKeysPage,
    pageTitle: () => 'SSH keys',
    breadcrumbs: () => [INSTANCES, crumb('SSH keys', lightsailPaths.sshKeys)],
  },
  {
    path: lightsailPaths.instancePattern,
    component: InstancePage,
    pageTitle: (params) => `${name(params)} | Instances`,
    breadcrumbs: (params) => [
      INSTANCES,
      crumb(name(params), lightsailPaths.instance(name(params))),
    ],
  },
  {
    path: lightsailPaths.networkingTypePattern,
    component: ChangeNetworkingTypePage,
    pageTitle: () => 'Change networking type',
    breadcrumbs: (params) => [
      INSTANCES,
      crumb(name(params), lightsailPaths.instance(name(params))),
      crumb('Change networking type', lightsailPaths.networkingType(name(params))),
    ],
    closesNavigation: true,
  },
];
