import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { agentCorePageRoute } from '../agentcore-route-helpers';
import { AgentBreadcrumbs } from './components/AgentBreadcrumbs';
import { runtimePaths } from './runtime-paths';

const OverviewPage = lazy(async () => ({
  default: (await import('./overview/OverviewPage')).OverviewPage,
}));
const AgentsPage = lazy(async () => ({
  default: (await import('./agents/AgentsPage')).AgentsPage,
}));
const DeployAgentPage = lazy(async () => ({
  default: (await import('./agents/DeployAgentPage')).DeployAgentPage,
}));
const AgentDetailsPage = lazy(async () => ({
  default: (await import('./agents/AgentDetailsPage')).AgentDetailsPage,
}));
const TestAgentPage = lazy(async () => ({
  default: (await import('./agents/TestAgentPage')).TestAgentPage,
}));
const UpdateAgentPage = lazy(async () => ({
  default: (await import('./agents/UpdateAgentPage')).UpdateAgentPage,
}));

const AGENTS_CRUMB: Breadcrumb = { text: 'Agents', href: agentCorePaths.agents };
const DEPLOY_TITLE = 'Deploy your code';
const UPDATE_TITLE = 'Update agent';
const TEST_TITLE = 'Test agent';

function agentRuntimeId(params: RouteParams): string {
  return params.agentRuntimeId ?? '';
}

function agentCrumb(params: RouteParams): Breadcrumb {
  const id = agentRuntimeId(params);
  return { text: id, href: runtimePaths.agent(id) };
}

/**
 * Overview, Agents and the agent pages. "create" comes before the agent id; the agent crumb
 * shows the name once it has loaded (AgentBreadcrumbs).
 */
export const runtimeRoutes: ServiceRoute[] = [
  agentCorePageRoute({ path: agentCorePaths.overview, component: OverviewPage, title: 'Overview' }),
  agentCorePageRoute({ path: agentCorePaths.agents, component: AgentsPage, title: 'Agents' }),
  {
    path: runtimePaths.deployAgent,
    component: DeployAgentPage,
    pageTitle: () => DEPLOY_TITLE,
    breadcrumbs: () => [AGENTS_CRUMB, { text: DEPLOY_TITLE, href: runtimePaths.deployAgent }],
    closesNavigation: true,
  },
  {
    path: runtimePaths.testAgentPattern,
    component: TestAgentPage,
    pageTitle: () => TEST_TITLE,
    breadcrumbs: (params) => [
      AGENTS_CRUMB,
      agentCrumb(params),
      { text: TEST_TITLE, href: runtimePaths.testAgent(agentRuntimeId(params)) },
    ],
    breadcrumbGroup: AgentBreadcrumbs,
  },
  {
    path: runtimePaths.updateAgentPattern,
    component: UpdateAgentPage,
    pageTitle: () => UPDATE_TITLE,
    breadcrumbs: (params) => [
      AGENTS_CRUMB,
      agentCrumb(params),
      { text: UPDATE_TITLE, href: runtimePaths.updateAgent(agentRuntimeId(params)) },
    ],
    closesNavigation: true,
    breadcrumbGroup: AgentBreadcrumbs,
  },
  {
    path: runtimePaths.agentPattern,
    component: AgentDetailsPage,
    pageTitle: agentRuntimeId,
    breadcrumbs: (params) => [AGENTS_CRUMB, agentCrumb(params)],
    breadcrumbGroup: AgentBreadcrumbs,
  },
];
