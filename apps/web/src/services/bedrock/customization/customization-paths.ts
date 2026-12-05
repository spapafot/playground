import { bedrockPaths, pathSegment } from '../bedrock-paths';

export const TAB_SEARCH_PARAM = 'tab';

export type CustomModelsTabId = 'models' | 'jobs';

export const CUSTOM_MODELS_TAB_IDS: readonly CustomModelsTabId[] = ['models', 'jobs'];

/**
 * The customization area's pages. Custom model and job ARNs hold ":" and "/", so each is one
 * URL-encoded segment. The form's static path is registered before the parameter routes.
 */
export const customizationPaths = {
  customModels: (tab?: CustomModelsTabId) =>
    tab ? `${bedrockPaths.customModels}?${TAB_SEARCH_PARAM}=${tab}` : bedrockPaths.customModels,
  createFineTuningJob: `${bedrockPaths.customModels}/create-fine-tuning-job`,
  modelPattern: `${bedrockPaths.customModels}/models/:modelArn`,
  model: (arn: string) => `${bedrockPaths.customModels}/models/${pathSegment(arn)}`,
  jobPattern: `${bedrockPaths.customModels}/jobs/:jobArn`,
  job: (arn: string) => `${bedrockPaths.customModels}/jobs/${pathSegment(arn)}`,
  settings: bedrockPaths.settings,
};

export function readCustomModelsTab(searchParams: URLSearchParams): CustomModelsTabId {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return CUSTOM_MODELS_TAB_IDS.find((candidate) => candidate === tab) ?? 'models';
}
