import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { lightsailPaths } from '../lightsail-paths';
import { crumb, name } from '../lightsail-route-helpers';

const NetworkingPage = lazy(async () => ({
  default: (await import('./NetworkingPage')).NetworkingPage,
}));
const CreateStaticIpPage = lazy(async () => ({
  default: (await import('./static-ips/CreateStaticIpPage')).CreateStaticIpPage,
}));
const StaticIpPage = lazy(async () => ({
  default: (await import('./static-ips/StaticIpPage')).StaticIpPage,
}));
const CreateLoadBalancerPage = lazy(async () => ({
  default: (await import('./load-balancers/CreateLoadBalancerPage')).CreateLoadBalancerPage,
}));
const LoadBalancerPage = lazy(async () => ({
  default: (await import('./load-balancers/LoadBalancerPage')).LoadBalancerPage,
}));
const CreateDistributionPage = lazy(async () => ({
  default: (await import('./distributions/CreateDistributionPage')).CreateDistributionPage,
}));
const DistributionPage = lazy(async () => ({
  default: (await import('./distributions/DistributionPage')).DistributionPage,
}));

const NETWORKING = crumb('Networking', lightsailPaths.networking);

/** The Networking page, static IPs, load balancers and distributions. Static segments ("create") before ":name". */
export const networkingRoutes: ServiceRoute[] = [
  {
    path: lightsailPaths.networking,
    component: NetworkingPage,
    pageTitle: () => 'Networking',
    breadcrumbs: () => [NETWORKING],
  },
  {
    path: lightsailPaths.createStaticIp,
    component: CreateStaticIpPage,
    pageTitle: () => 'Create a static IP',
    breadcrumbs: () => [NETWORKING, crumb('Create a static IP', lightsailPaths.createStaticIp)],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.staticIpPattern,
    component: StaticIpPage,
    pageTitle: (params) => `${name(params)} | Static IPs`,
    breadcrumbs: (params) => [
      NETWORKING,
      crumb(name(params), lightsailPaths.staticIp(name(params))),
    ],
  },
  {
    path: lightsailPaths.createLoadBalancer,
    component: CreateLoadBalancerPage,
    pageTitle: () => 'Create a load balancer',
    breadcrumbs: () => [
      NETWORKING,
      crumb('Create a load balancer', lightsailPaths.createLoadBalancer),
    ],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.loadBalancerPattern,
    component: LoadBalancerPage,
    pageTitle: (params) => `${name(params)} | Load balancers`,
    breadcrumbs: (params) => [
      NETWORKING,
      crumb(name(params), lightsailPaths.loadBalancer(name(params))),
    ],
  },
  {
    path: lightsailPaths.createDistribution,
    component: CreateDistributionPage,
    pageTitle: () => 'Create a distribution',
    breadcrumbs: () => [
      NETWORKING,
      crumb('Create a distribution', lightsailPaths.createDistribution),
    ],
    closesNavigation: true,
  },
  {
    path: lightsailPaths.distributionPattern,
    component: DistributionPage,
    pageTitle: (params) => `${name(params)} | Distributions`,
    breadcrumbs: (params) => [
      NETWORKING,
      crumb(name(params), lightsailPaths.distribution(name(params))),
    ],
  },
];
