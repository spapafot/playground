import { bedrockPaths, pathSegment } from '../bedrock-paths';

const LIST = bedrockPaths.promptManagement;

export const promptPaths = {
  list: LIST,
  create: `${LIST}/create`,
  promptPattern: `${LIST}/:promptId`,
  prompt: (promptId: string) => `${LIST}/${pathSegment(promptId)}`,
  builderPattern: `${LIST}/:promptId/builder`,
  builder: (promptId: string) => `${LIST}/${pathSegment(promptId)}/builder`,
  versionPattern: `${LIST}/:promptId/versions/:version`,
  version: (promptId: string, version: string) =>
    `${LIST}/${pathSegment(promptId)}/versions/${pathSegment(version)}`,
} as const;
