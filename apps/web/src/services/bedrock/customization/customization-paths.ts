import { bedrockPaths, pathSegment } from '../bedrock-paths';

/**
 * The customization area's pages. Custom model and job ARNs hold ":" and "/", so each is one
 * URL-encoded segment. The form's static path is registered before the parameter routes.
 */
export const customizationPaths = {
  customModels: bedrockPaths.customModels,
  createFineTuningJob: `${bedrockPaths.customModels}/create-fine-tuning-job`,
  createDistillationJob: `${bedrockPaths.customModels}/create-distillation-job`,
  modelPattern: `${bedrockPaths.customModels}/models/:modelArn`,
  model: (arn: string) => `${bedrockPaths.customModels}/models/${pathSegment(arn)}`,
  jobPattern: `${bedrockPaths.customModels}/jobs/:jobArn`,
  job: (arn: string) => `${bedrockPaths.customModels}/jobs/${pathSegment(arn)}`,
  settings: bedrockPaths.settings,
};
