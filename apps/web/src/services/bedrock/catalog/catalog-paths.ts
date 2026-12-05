import { bedrockPaths, pathSegment } from '../bedrock-paths';

/** The query parameter that preselects a model in the playground. */
export const PLAYGROUND_MODEL_PARAM = 'modelId';

export const catalogPaths = {
  modelDetailsPattern: `${bedrockPaths.modelCatalog}/:modelId`,
  /** Model ids hold ":" (anthropic.claude-sonnet-4-5-20250929-v1:0): one encoded segment. */
  modelDetails: (modelId: string) => `${bedrockPaths.modelCatalog}/${pathSegment(modelId)}`,
  playgroundWithModel: (modelId: string) =>
    `${bedrockPaths.playground}?${new URLSearchParams({ [PLAYGROUND_MODEL_PARAM]: modelId })}`,
};
