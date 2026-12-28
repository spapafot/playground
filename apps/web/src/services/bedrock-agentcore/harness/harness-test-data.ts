import { API as TOOLS_API, gateway, SERVICE_ROLES } from '../tools/tools-test-data';
import type { Harness, HarnessHook, HarnessSkill, HarnessSummary } from './harness-types';

const API_ROOT = '/api/bedrock-agentcore';
const ARN_PREFIX = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';

export const HARNESS_ID = 'support-gbg23dp0qt';
export const HARNESS_NAME = 'support';
export const MODEL_ID = 'amazon.nova-micro-v1:0';
export const MEMORY_ARN = `${ARN_PREFIX}:memory/notes-abcdefghij`;
const UPDATED_AT = '2026-12-20T10:00:00.000Z';

export const API = {
  harnesses: `${API_ROOT}/harnesses`,
  harness: `${API_ROOT}/harnesses/${HARNESS_ID}`,
  invocations: `${API_ROOT}/harnesses/${HARNESS_ID}/invocations`,
};

/** One of each source. */
export const SKILLS: HarnessSkill[] = [
  { type: 'S3', uri: 's3://lc-skills/sum/' },
  {
    type: 'GIT',
    url: 'https://git.example.com/skills.git',
    path: 'sum',
    credentialArn: `${ARN_PREFIX}:token-vault/default/apikeycredentialprovider/lc-git`,
    username: 'lc',
  },
  { type: 'PATH', path: '/opt/skills' },
  { type: 'AWS', paths: ['core-skills/*', 'more, skills/*'] },
];

export const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-guard';

/** One of each target, and one that the emulator never runs. */
export const HOOKS: HarnessHook[] = [
  {
    name: 'guard',
    event: 'BEFORE_INVOCATION',
    target: { type: 'LAMBDA', arn: FUNCTION_ARN, timeoutSeconds: 5, failureMode: 'allow' },
  },
  {
    name: 'log',
    event: 'AFTER_INVOCATION',
    target: { type: 'SNS', arn: 'arn:aws:sns:us-east-1:000000000000:lc-topic' },
  },
  {
    name: 'ask',
    event: 'BEFORE_TOOL_CALL',
    target: {
      type: 'EVENT_BRIDGE',
      arn: 'arn:aws:events:us-east-1:000000000000:event-bus/lc-bus',
    },
  },
  {
    name: 'audit',
    event: 'AFTER_TOOL_CALL',
    target: { type: 'LAMBDA', arn: FUNCTION_ARN, timeoutSeconds: 30, failureMode: 'deny' },
  },
];

export function harnessSummary(overrides: Partial<HarnessSummary> = {}): HarnessSummary {
  return {
    id: HARNESS_ID,
    arn: `${ARN_PREFIX}:harness/${HARNESS_ID}`,
    name: HARNESS_NAME,
    version: '1',
    status: 'READY',
    createdAt: UPDATED_AT,
    updatedAt: UPDATED_AT,
    ...overrides,
  };
}

export function createHarness(overrides: Partial<Harness> = {}): Harness {
  return {
    ...harnessSummary(),
    roleArn: SERVICE_ROLES.roles[0]?.arn ?? null,
    model: { provider: 'BEDROCK', modelId: MODEL_ID },
    inference: { temperature: null, topP: null, maxTokens: null, additionalParams: {} },
    systemPrompt: 'You help.',
    tools: [
      { key: 'agentcore_browser:', type: 'agentcore_browser', name: 'browser', arn: null },
      { key: 'inline_function:weather', type: 'inline_function', name: 'weather', arn: null },
    ],
    allowedTools: ['*'],
    skills: [],
    hooks: [],
    networkMode: 'PUBLIC',
    vpc: null,
    memory: { type: 'MANAGED', arn: `${ARN_PREFIX}:memory/harness_support-abcdefghij` },
    maxIterations: 75,
    maxTokens: null,
    timeoutSeconds: 3600,
    truncationStrategy: 'summarization',
    failureReason: null,
    ...overrides,
  };
}

/** What the pickers of the form read. */
export const FORM_ROUTES = {
  '/api/bedrock/model-options': {
    body: {
      models: [
        {
          modelId: MODEL_ID,
          modelName: 'Nova Micro',
          providerName: 'Amazon',
          inputModalities: ['TEXT'],
          outputModalities: ['TEXT'],
          inferenceTypesSupported: ['ON_DEMAND'],
        },
        {
          modelId: 'amazon.titan-image-v1',
          modelName: 'Titan Image',
          providerName: 'Amazon',
          inputModalities: ['TEXT'],
          outputModalities: ['IMAGE'],
          inferenceTypesSupported: ['ON_DEMAND'],
        },
      ],
      inferenceProfiles: [],
    },
  },
  [TOOLS_API.browsers]: { body: { browsers: [] } },
  [TOOLS_API.gateways]: { body: { gateways: [gateway()] } },
  [`${API_ROOT}/memories`]: {
    body: { memories: [{ id: 'notes-abcdefghij', name: 'notes', arn: MEMORY_ARN }] },
  },
  [TOOLS_API.serviceRoles]: { body: SERVICE_ROLES },
};
