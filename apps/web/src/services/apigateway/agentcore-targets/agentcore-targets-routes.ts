import { lazy } from 'react';

import type { ServiceRoute } from '../../types';
import { apigatewayPaths } from '../apigateway-paths';

const AgentCoreTargetsPage = lazy(async () => ({
  default: (await import('./AgentCoreTargetsPage')).AgentCoreTargetsPage,
}));
const CreateAgentCoreTargetPage = lazy(async () => ({
  default: (await import('./CreateAgentCoreTargetPage')).CreateAgentCoreTargetPage,
}));

export const AGENTCORE_TARGETS_TITLE = 'AgentCore targets';
const AGENTCORE_TARGETS_BREADCRUMB = {
  text: AGENTCORE_TARGETS_TITLE,
  href: apigatewayPaths.agentCoreTargets,
};

export const AGENTCORE_TARGET_ROUTES: ServiceRoute[] = [
  {
    path: apigatewayPaths.agentCoreTargets,
    component: AgentCoreTargetsPage,
    pageTitle: () => AGENTCORE_TARGETS_TITLE,
    breadcrumbs: () => [AGENTCORE_TARGETS_BREADCRUMB],
  },
  {
    path: apigatewayPaths.createAgentCoreTarget,
    component: CreateAgentCoreTargetPage,
    pageTitle: () => `Create AgentCore target | ${AGENTCORE_TARGETS_TITLE}`,
    breadcrumbs: () => [
      AGENTCORE_TARGETS_BREADCRUMB,
      { text: 'Create AgentCore target', href: apigatewayPaths.createAgentCoreTarget },
    ],
    closesNavigation: true,
  },
];
