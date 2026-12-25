import { bedrockPaths, pathSegment } from '../bedrock-paths';

const LIST = bedrockPaths.flows;

export const flowPaths = {
  list: LIST,
  flowPattern: `${LIST}/:flowId`,
  flow: (flowId: string) => `${LIST}/${pathSegment(flowId)}`,
  builderPattern: `${LIST}/:flowId/builder`,
  builder: (flowId: string) => `${LIST}/${pathSegment(flowId)}/builder`,
  versionPattern: `${LIST}/:flowId/versions/:version`,
  version: (flowId: string, version: string) =>
    `${LIST}/${pathSegment(flowId)}/versions/${pathSegment(version)}`,
} as const;
