import { Hono } from 'hono';
import { createBuildAssessRoutes } from './build-assess/routes.js';
import type { BedrockAreaRoutes, BedrockContext } from './bedrock-context.js';
import { createCatalogRoutes } from './catalog/routes.js';
import { createCustomizationRoutes } from './customization/routes.js';
import { createFlowsRoutes } from './flows/routes.js';
import { createInferenceRoutes } from './inference/routes.js';
import { createKnowledgeBasesRoutes } from './knowledge-bases/routes.js';
import { createPromptManagementRoutes } from './prompt-management/routes.js';
import { createSafeguardsRoutes } from './safeguards/routes.js';
import { createSharedRoutes } from './shared/routes.js';

/**
 * Each area owns one folder and defines its full paths under its own prefixes, so they are all
 * mounted at the module root. The prefixes do not overlap:
 * - shared: /model-options, /service-roles, /s3-buckets
 * - catalog: /foundation-models, /runtime
 * - inference: /inference-profiles, /prompt-routers, /batch-inference-jobs,
 *   /provisioned-throughputs
 * - customization: /custom-models, /customization-jobs, /invocation-logging
 * - knowledge-bases: /knowledge-bases
 * - prompt-management: /prompts
 * - flows: /flows
 * - safeguards: /guardrails, /automated-reasoning-policies
 * - build-assess: /data-automation, /evaluation-jobs
 */
const AREA_ROUTES: readonly BedrockAreaRoutes[] = [
  createSharedRoutes,
  createCatalogRoutes,
  createInferenceRoutes,
  createCustomizationRoutes,
  createKnowledgeBasesRoutes,
  createPromptManagementRoutes,
  createFlowsRoutes,
  createSafeguardsRoutes,
  createBuildAssessRoutes,
];

export function createBedrockRoutes(context: BedrockContext): Hono {
  const routes = new Hono();
  for (const createRoutes of AREA_ROUTES) {
    routes.route('/', createRoutes(context));
  }
  return routes;
}
