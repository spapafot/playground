import { Hono } from 'hono';
import type { AgentCoreAreaRoutes, AgentCoreContext } from './agentcore-context.js';
import { createCapacityProviderRoutes } from './capacity-providers/routes.js';
import { createConsentPortalsRoutes } from './consent-portals/routes.js';
import { createEvaluationsRoutes } from './evaluations/routes.js';
import { createHarnessRoutes } from './harness/routes.js';
import { createIdentityRoutes } from './identity/routes.js';
import { createIdentityMemoryRoutes } from './identity-memory/routes.js';
import { createMemoryContentsRoutes } from './memory-contents/routes.js';
import { createOptimizationsRoutes } from './optimizations/routes.js';
import { createPolicyRoutes } from './policy/routes.js';
import { createRuntimeRoutes } from './runtime/routes.js';
import { createSharedRoutes } from './shared/routes.js';
import { createToolSessionsRoutes } from './tool-sessions/routes.js';
import { createToolsRoutes } from './tools/routes.js';

/**
 * Each area owns one folder and defines its full paths under its own prefixes, all mounted at
 * the module root. The prefixes do not overlap:
 * - shared: /service-roles, /s3-buckets, /container-images, /tags
 * - runtime: /agent-runtimes
 * - harness: /harnesses
 * - tools: /browsers, /browser-profiles, /code-interpreters, /gateways, /configuration-bundles
 * - tool-sessions: /browsers/:id/sessions, /code-interpreters/:id/sessions
 * - identity-memory: /oauth2-credential-providers, /token-vault, /memories, /batch-evaluations
 * - evaluations: /evaluators, /evaluation-configurations
 * - optimizations: /ab-tests
 * - policy: /policy-engines
 * - capacity-providers: /capacity-providers
 * - consent-portals: /consent-portals
 * - identity: /api-key-credential-providers, /workload-identities
 * - memory-contents: /memories/:id/actors, /sessions, /events, /records
 */
const AREA_ROUTES: readonly AgentCoreAreaRoutes[] = [
  createSharedRoutes,
  createRuntimeRoutes,
  createHarnessRoutes,
  createToolsRoutes,
  createToolSessionsRoutes,
  createIdentityMemoryRoutes,
  createIdentityRoutes,
  createConsentPortalsRoutes,
  createEvaluationsRoutes,
  createOptimizationsRoutes,
  createPolicyRoutes,
  createCapacityProviderRoutes,
  createMemoryContentsRoutes,
];

export function createAgentCoreRoutes(context: AgentCoreContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
