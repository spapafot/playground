import { bedrockPaths, pathSegment } from '../bedrock-paths';

const LIST = bedrockPaths.flows;

export const flowPaths = {
  list: LIST,
  flowPattern: `${LIST}/:flowId`,
  flow: (flowId: string) => `${LIST}/${pathSegment(flowId)}`,
  versionPattern: `${LIST}/:flowId/versions/:version`,
  version: (flowId: string, version: string) =>
    `${LIST}/${pathSegment(flowId)}/versions/${pathSegment(version)}`,
} as const;
