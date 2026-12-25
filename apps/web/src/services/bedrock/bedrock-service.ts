import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { BEDROCK_BASE_PATH, bedrockPaths } from './bedrock-paths';
import { buildBedrockNavItems } from './bedrock-navigation';
import { buildAssessRoutes } from './build-assess/build-assess-routes';
import { catalogRoutes } from './catalog/catalog-routes';
import { customizationRoutes } from './customization/customization-routes';
import { flowRoutes } from './flows/flow-routes';
import { inferenceRoutes } from './inference/inference-routes';
import { knowledgeBasesRoutes } from './knowledge-bases/knowledge-bases-routes';
import { promptRoutes } from './prompt-management/prompt-routes';
import { safeguardsRoutes } from './safeguards/safeguards-routes';

/**
 * Amazon Bedrock. The side navigation lists only what the emulator implements; see
 * docs/screens/bedrock.md for what is left out and why.
 */
export const bedrockService: ServiceDefinition = {
  id: 'bedrock',
  name: 'Amazon Bedrock',
  fullName: 'Amazon Bedrock',
  documentTitleName: 'Amazon Bedrock',
  description: 'Build generative AI applications with foundation models',
  category: 'Machine Learning',
  icon: SERVICE_ICONS.bedrock,
  basePath: BEDROCK_BASE_PATH,
  homePath: bedrockPaths.overview,
  navItems: buildBedrockNavItems(),
  routes: [
    ...catalogRoutes,
    ...inferenceRoutes,
    ...customizationRoutes,
    ...knowledgeBasesRoutes,
    ...flowRoutes,
    ...safeguardsRoutes,
    ...promptRoutes,
    ...buildAssessRoutes,
  ],
};
