import { lazy, type ComponentType } from 'react';
import { generatePath } from 'react-router-dom';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { CLASSIC_LOAD_BALANCER_TYPE, ec2Paths, LOAD_BALANCER_SEARCH_PARAMS } from '../ec2-paths';
import { listenerPathPatterns } from './listener-paths';

const LoadBalancerListPage = lazy(async () => ({
  default: (await import('./LoadBalancerListPage')).LoadBalancerListPage,
}));
const CreateLoadBalancerPage = lazy(async () => ({
  default: (await import('./CreateLoadBalancerPage')).CreateLoadBalancerPage,
}));
const CreateApplicationLoadBalancerPage = lazy(async () => ({
  default: (await import('./CreateApplicationLoadBalancerPage')).CreateApplicationLoadBalancerPage,
}));
const CreateNetworkLoadBalancerPage = lazy(async () => ({
  default: (await import('./CreateNetworkLoadBalancerPage')).CreateNetworkLoadBalancerPage,
}));
const CreateGatewayLoadBalancerPage = lazy(async () => ({
  default: (await import('./CreateGatewayLoadBalancerPage')).CreateGatewayLoadBalancerPage,
}));
const CreateClassicLoadBalancerPage = lazy(async () => ({
  default: (await import('./CreateClassicLoadBalancerPage')).CreateClassicLoadBalancerPage,
}));
const LoadBalancerDetailPage = lazy(async () => ({
  default: (await import('./LoadBalancerDetailPage')).LoadBalancerDetailPage,
}));

const AddListenerPage = lazy(async () => ({
  default: (await import('./ListenerFormPages')).AddListenerPage,
}));
const EditListenerPage = lazy(async () => ({
  default: (await import('./ListenerFormPages')).EditListenerPage,
}));
const AddRulePage = lazy(async () => ({
  default: (await import('./RuleFormPages')).AddRulePage,
}));
const EditRulePage = lazy(async () => ({
  default: (await import('./RuleFormPages')).EditRulePage,
}));
const ReprioritizeRulesPage = lazy(async () => ({
  default: (await import('./ReprioritizeRulesPage')).ReprioritizeRulesPage,
}));

const LOAD_BALANCERS_BREADCRUMB: Breadcrumb = {
  text: 'Load balancers',
  href: ec2Paths.loadBalancers,
};

function loadBalancerNameOf(params: RouteParams): string {
  return params.loadBalancerName ?? '';
}

/**
 * A create form under "Load balancers". The console's browser title and its breadcrumb differ:
 * the breadcrumb repeats the page heading.
 */
function createRoute(
  path: string,
  component: ComponentType,
  title: string,
  breadcrumb: string,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: () => title,
    breadcrumbs: () => [LOAD_BALANCERS_BREADCRUMB, { text: breadcrumb, href: path }],
    closesNavigation: true,
  };
}

/** A form page about one listener, under its load balancer. */
function listenerFormRoute(path: string, component: ComponentType, title: string): ServiceRoute {
  return {
    path,
    component,
    pageTitle: () => title,
    breadcrumbs: (params) => {
      const name = loadBalancerNameOf(params);
      return [
        LOAD_BALANCERS_BREADCRUMB,
        { text: name, href: ec2Paths.loadBalancer(name, { listenerId: params.listenerId }) },
        { text: title, href: generatePath(path, params) },
      ];
    },
    closesNavigation: true,
  };
}

// Static segments such as "create" come before the routes with a parameter.
export const loadBalancersRoutes: ServiceRoute[] = [
  {
    path: ec2Paths.loadBalancers,
    component: LoadBalancerListPage,
    pageTitle: () => 'Load balancers',
    breadcrumbs: () => [LOAD_BALANCERS_BREADCRUMB],
  },
  createRoute(
    ec2Paths.createLoadBalancer,
    CreateLoadBalancerPage,
    'Compare and select load balancer',
    'Compare and select load balancer type',
  ),
  createRoute(
    ec2Paths.createApplicationLoadBalancer,
    CreateApplicationLoadBalancerPage,
    'Create application load balancer',
    'Create Application Load Balancer',
  ),
  createRoute(
    ec2Paths.createNetworkLoadBalancer,
    CreateNetworkLoadBalancerPage,
    'Create network load balancer',
    'Create Network Load Balancer',
  ),
  createRoute(
    ec2Paths.createGatewayLoadBalancer,
    CreateGatewayLoadBalancerPage,
    'Create gateway load balancer',
    'Create Gateway Load Balancer',
  ),
  createRoute(
    ec2Paths.createClassicLoadBalancer,
    CreateClassicLoadBalancerPage,
    'Create classic load balancer',
    'Create Classic Load Balancer',
  ),
  {
    path: ec2Paths.loadBalancerPattern,
    component: LoadBalancerDetailPage,
    pageTitle: loadBalancerNameOf,
    breadcrumbs: (params, searchParams) => [
      LOAD_BALANCERS_BREADCRUMB,
      {
        text: loadBalancerNameOf(params),
        href: ec2Paths.loadBalancer(loadBalancerNameOf(params), {
          classic:
            searchParams.get(LOAD_BALANCER_SEARCH_PARAMS.type) === CLASSIC_LOAD_BALANCER_TYPE,
        }),
      },
    ],
  },
  listenerFormRoute(listenerPathPatterns.addListener, AddListenerPage, 'Add listener'),
  listenerFormRoute(listenerPathPatterns.editListener, EditListenerPage, 'Edit listener'),
  listenerFormRoute(listenerPathPatterns.addRule, AddRulePage, 'Add rule'),
  listenerFormRoute(
    listenerPathPatterns.reprioritizeRules,
    ReprioritizeRulesPage,
    'Reprioritize rules',
  ),
  listenerFormRoute(listenerPathPatterns.editRule, EditRulePage, 'Edit rule'),
];
