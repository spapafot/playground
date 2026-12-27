import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { buildAgentCoreNavItems } from './agentcore-navigation';
import { AGENTCORE_BASE_PATH, agentCorePaths } from './agentcore-paths';
import { capacityProviderRoutes } from './capacity-providers/capacity-routes';
import { consentPortalsRoutes } from './consent-portals/consent-portals-routes';
import { evaluationsRoutes } from './evaluations/evaluations-routes';
import { identityRoutes } from './identity/identity-routes';
import { identityMemoryRoutes } from './identity-memory/identity-memory-routes';
import { harnessRoutes } from './harness/harness-routes';
import { optimizationsRoutes } from './optimizations/optimizations-routes';
import { policyRoutes } from './policy/policy-routes';
import { runtimeRoutes } from './runtime/runtime-routes';
import { toolsRoutes } from './tools/tools-routes';

/**
 * Amazon Bedrock AgentCore. The side navigation lists only what the emulator implements; see
 * docs/screens/agentcore.md for what is left out and why.
 */
export const agentCoreService: ServiceDefinition = {
  id: 'bedrock-agentcore',
  name: 'Amazon Bedrock AgentCore',
  fullName: 'Amazon Bedrock AgentCore',
  documentTitleName: 'Amazon Bedrock AgentCore',
  description: 'Deploy and operate AI agents with runtimes, tools, identity and memory',
  category: 'Machine Learning',
  icon: SERVICE_ICONS['bedrock-agentcore'],
  basePath: AGENTCORE_BASE_PATH,
  homePath: agentCorePaths.overview,
  navItems: buildAgentCoreNavItems(),
  routes: [
    ...runtimeRoutes,
    ...harnessRoutes,
    ...toolsRoutes,
    ...evaluationsRoutes,
    ...optimizationsRoutes,
    ...policyRoutes,
    ...capacityProviderRoutes,
    ...identityRoutes,
    ...consentPortalsRoutes,
    ...identityMemoryRoutes,
  ],
};
