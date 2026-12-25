import { bedrockPaths, pathSegment, withTab } from '../bedrock-paths';

export const CUSTOM_MODELS_TAB_IDS = ['models', 'jobs'] as const;
export type CustomModelsTabId = (typeof CUSTOM_MODELS_TAB_IDS)[number];

/**
 * The customization area's pages. Custom model and job ARNs hold ":" and "/", so each is one
 * URL-encoded segment. The form's static path is registered before the parameter routes.
 */
export const customizationPaths = {
  customModels: (tab?: CustomModelsTabId) => withTab(bedrockPaths.customModels, tab),
  createFineTuningJob: `${bedrockPaths.customModels}/create-fine-tuning-job`,
  modelPattern: `${bedrockPaths.customModels}/models/:modelArn`,
  model: (arn: string) => `${bedrockPaths.customModels}/models/${pathSegment(arn)}`,
  jobPattern: `${bedrockPaths.customModels}/jobs/:jobArn`,
  job: (arn: string) => `${bedrockPaths.customModels}/jobs/${pathSegment(arn)}`,
  settings: bedrockPaths.settings,
};
