import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import { flowPaths } from './flow-paths';
import { FlowBreadcrumbs } from './FlowBreadcrumbs';

const FlowListPage = lazy(async () => ({
  default: (await import('./FlowListPage')).FlowListPage,
}));
const FlowDetailsPage = lazy(async () => ({
  default: (await import('./FlowDetailsPage')).FlowDetailsPage,
}));
const FlowBuilderPage = lazy(async () => ({
  default: (await import('./builder/FlowBuilderPage')).FlowBuilderPage,
}));
const FlowVersionPage = lazy(async () => ({
  default: (await import('./FlowVersionPage')).FlowVersionPage,
}));

const LIST_TITLE = 'Flows';
const LIST_CRUMB: Breadcrumb = { text: LIST_TITLE, href: flowPaths.list };

function flowIdOf(params: RouteParams): string {
  return params.flowId ?? '';
}

/** "Flows" > the flow (its id until FlowBreadcrumbs swaps in the name). */
function flowCrumbs(params: RouteParams): Breadcrumb[] {
  const flowId = flowIdOf(params);
  return [LIST_CRUMB, { text: flowId, href: flowPaths.flow(flowId) }];
}

export const flowRoutes: ServiceRoute[] = [
  bedrockPageRoute({ path: flowPaths.list, component: FlowListPage, title: LIST_TITLE }),
  {
    path: flowPaths.flowPattern,
    component: FlowDetailsPage,
    pageTitle: (params) => `${flowIdOf(params)} | ${LIST_TITLE}`,
    breadcrumbs: flowCrumbs,
    breadcrumbGroup: FlowBreadcrumbs,
  },
  {
    path: flowPaths.builderPattern,
    component: FlowBuilderPage,
    pageTitle: (params) => `Flow builder | ${flowIdOf(params)} | ${LIST_TITLE}`,
    breadcrumbs: (params) => [
      ...flowCrumbs(params),
      { text: 'Flow builder', href: flowPaths.builder(flowIdOf(params)) },
    ],
    breadcrumbGroup: FlowBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: flowPaths.versionPattern,
    component: FlowVersionPage,
    pageTitle: (params) => `Version ${params.version ?? ''} | ${flowIdOf(params)} | ${LIST_TITLE}`,
    breadcrumbs: (params) => [
      ...flowCrumbs(params),
      {
        text: `Version ${params.version ?? ''}`,
        href: flowPaths.version(flowIdOf(params), params.version ?? ''),
      },
    ],
    breadcrumbGroup: FlowBreadcrumbs,
  },
];
