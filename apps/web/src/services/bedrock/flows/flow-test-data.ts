import type { Flow, FlowAlias, FlowDefinition, FlowSummary } from './flow-types';

export const FLOW_ID = 'FLOW123456';
export const FLOWS_API = '/api/bedrock/flows';
export const FLOW_API = `${FLOWS_API}/${FLOW_ID}`;
export const FLOWS_PATH = '/bedrock/flows';
export const FLOW_PATH = `${FLOWS_PATH}/${FLOW_ID}`;
export const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-flow-role';
const SAVED_AT = '2026-12-20T10:00:00.000Z';

export const DEFINITION: FlowDefinition = {
  nodes: [
    {
      name: 'FlowInput',
      type: 'Input',
      configuration: { input: {} },
      outputs: [{ name: 'document', type: 'String' }],
    },
    {
      name: 'FlowOutput',
      type: 'Output',
      configuration: { output: {} },
      inputs: [{ name: 'document', type: 'String', expression: '$.data' }],
    },
  ],
  connections: [
    {
      name: 'InputToOutput',
      type: 'Data',
      source: 'FlowInput',
      target: 'FlowOutput',
      configuration: { data: { sourceOutput: 'document', targetInput: 'document' } },
    },
  ],
};

export function flowSummary(overrides: Partial<FlowSummary> = {}): FlowSummary {
  return {
    id: FLOW_ID,
    arn: `arn:aws:bedrock:us-east-1:000000000000:flow/${FLOW_ID}`,
    name: 'lc-flow',
    description: 'Summaries',
    status: 'Prepared',
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT,
    ...overrides,
  };
}

export function flow(overrides: Partial<Flow> = {}): Flow {
  return {
    ...flowSummary(),
    roleArn: ROLE_ARN,
    kmsKeyArn: null,
    definition: DEFINITION,
    validations: [],
    ...overrides,
  };
}

export function flowAlias(overrides: Partial<FlowAlias> = {}): FlowAlias {
  return {
    id: 'ALIAS12345',
    arn: `arn:aws:bedrock:us-east-1:000000000000:flow/${FLOW_ID}/alias/ALIAS12345`,
    name: 'prod',
    description: 'Live',
    version: '1',
    createdAt: SAVED_AT,
    updatedAt: SAVED_AT,
    ...overrides,
  };
}
