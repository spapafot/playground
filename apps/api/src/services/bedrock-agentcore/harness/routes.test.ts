import {
  BedrockAgentCoreClient,
  InvokeHarnessCommand,
  type InvokeHarnessCommandOutput,
  RuntimeClientError,
  StopRuntimeSessionCommand,
} from '@aws-sdk/client-bedrock-agentcore';
import {
  BedrockAgentCoreControlClient,
  CreateHarnessCommand,
  DeleteHarnessCommand,
  GetGatewayCommand,
  GetHarnessCommand,
  type Harness,
  type HarnessHook,
  type HarnessSkill,
  type HarnessTool,
  ListHarnessesCommand,
  UpdateHarnessCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestAgentCoreContext, withApiErrors } from '../agentcore-test-context.js';
import { createHarnessRoutes } from './routes.js';

const controlMock = mockClient(BedrockAgentCoreControlClient);
const dataMock = mockClient(BedrockAgentCoreClient);
const routes = withApiErrors(createHarnessRoutes(createTestAgentCoreContext()));

const ARN_PREFIX = 'arn:aws:bedrock-agentcore:us-east-1:000000000000';
const HARNESS_ID = 'support-gbg23dp0qt';
const HARNESS_ARN = `${ARN_PREFIX}:harness/${HARNESS_ID}`;
const RUNTIME_ARN = `${ARN_PREFIX}:runtime/harness_${HARNESS_ID}`;
const GATEWAY_ID = 'orders-abcdefghij';
const GATEWAY_ARN = `${ARN_PREFIX}:gateway/${GATEWAY_ID}`;
const MEMORY_ARN = `${ARN_PREFIX}:memory/notes-abcdefghij`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-ac-harness';
const MODEL_ID = 'amazon.nova-micro-v1:0';
const SESSION_ID = 'support-session-0000000000000000000000';
const CREATED_AT = new Date('2026-12-20T10:00:00Z');
const PAGE = `/harnesses/${HARNESS_ID}`;

const WEATHER_TOOL = {
  type: 'inline_function',
  name: 'weather',
  config: { inlineFunction: { description: 'Weather', inputSchema: { type: 'object' } } },
} satisfies HarnessTool;

const GATEWAY_TOOL = {
  type: 'agentcore_gateway',
  name: GATEWAY_ID,
  config: { agentCoreGateway: { gatewayArn: GATEWAY_ARN } },
};

const API_KEY_ARN = `${ARN_PREFIX}:token-vault/default/apikeycredentialprovider/lc-git`;
const FUNCTION_ARN = 'arn:aws:lambda:us-east-1:000000000000:function:lc-guard';
const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:lc-topic';
const EVENT_BUS_ARN = 'arn:aws:events:us-east-1:000000000000:event-bus/lc-bus';

/** Each kind of skill as the service has it, and as the route answers and takes it. */
const SKILLS: [HarnessSkill, object][] = [
  [{ s3: { uri: 's3://lc-skills/sum/' } }, { type: 'S3', uri: 's3://lc-skills/sum/' }],
  [
    {
      git: {
        url: 'https://git.example.com/skills.git',
        path: 'sum',
        auth: { credentialArn: API_KEY_ARN, username: 'lc' },
      },
    },
    {
      type: 'GIT',
      url: 'https://git.example.com/skills.git',
      path: 'sum',
      credentialArn: API_KEY_ARN,
      username: 'lc',
    },
  ],
  [{ path: '/opt/skills' }, { type: 'PATH', path: '/opt/skills' }],
  [{ awsSkills: {} }, { type: 'AWS', paths: [] }],
  [{ awsSkills: { paths: ['core-skills/*'] } }, { type: 'AWS', paths: ['core-skills/*'] }],
];

const GUARD = { arn: FUNCTION_ARN, timeoutSeconds: 5, failureMode: 'allow' } as const;
const HOOKS: [HarnessHook, object][] = [
  [
    { beforeInvocation: { name: 'guard', target: { lambda: GUARD } } },
    { name: 'guard', event: 'BEFORE_INVOCATION', target: { type: 'LAMBDA', ...GUARD } },
  ],
  [
    { afterInvocation: { name: 'log', target: { sns: { arn: TOPIC_ARN } } } },
    { name: 'log', event: 'AFTER_INVOCATION', target: { type: 'SNS', arn: TOPIC_ARN } },
  ],
  [
    { beforeToolCall: { name: 'ask', target: { eventBridge: { arn: EVENT_BUS_ARN } } } },
    {
      name: 'ask',
      event: 'BEFORE_TOOL_CALL',
      target: { type: 'EVENT_BRIDGE', arn: EVENT_BUS_ARN },
    },
  ],
  [
    { afterToolCall: { name: 'check', target: { lambda: GUARD } } },
    { name: 'check', event: 'AFTER_TOOL_CALL', target: { type: 'LAMBDA', ...GUARD } },
  ],
];

/** How the service answers 0.4. */
const STORED_TOP_P = 0.4000000059604645;

const HARNESS: Harness = {
  harnessId: HARNESS_ID,
  harnessName: 'support',
  arn: HARNESS_ARN,
  harnessVersion: '2',
  status: 'READY',
  executionRoleArn: ROLE_ARN,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
  model: { bedrockModelConfig: { modelId: MODEL_ID, temperature: 0.5, topP: STORED_TOP_P } },
  systemPrompt: [{ text: 'You help.' }],
  tools: [{ type: 'agentcore_browser', name: 'web' }, WEATHER_TOOL],
  skills: [],
  allowedTools: ['*'],
  truncation: { strategy: 'summarization' },
  environment: {
    agentCoreRuntimeEnvironment: {
      agentRuntimeArn: RUNTIME_ARN,
      agentRuntimeName: 'harness_support',
      agentRuntimeId: `harness_${HARNESS_ID}`,
      lifecycleConfiguration: { idleRuntimeSessionTimeout: 900, maxLifetime: 28800 },
      networkConfiguration: { networkMode: 'PUBLIC' },
    },
  },
  memory: { agentCoreMemoryConfiguration: { arn: MEMORY_ARN, actorId: 'bob', messagesCount: 5 } },
  maxIterations: 75,
  timeoutSeconds: 3600,
};

function updateInput() {
  return controlMock.commandCalls(UpdateHarnessCommand)[0]?.args[0].input;
}

beforeEach(() => {
  controlMock.reset();
  dataMock.reset();
  controlMock.on(GetGatewayCommand).resolves({ gatewayArn: GATEWAY_ARN });
  controlMock.on(GetHarnessCommand).resolves({ harness: HARNESS });
  controlMock.on(UpdateHarnessCommand).resolves({ harness: HARNESS });
});

describe('AgentCore harness routes', () => {
  it('should list the harnesses of every page', async () => {
    // Arrange
    const { harnessId, harnessName, arn, status, createdAt, updatedAt } = HARNESS;
    const summary = { harnessId, harnessName, arn, status, createdAt, updatedAt };
    controlMock
      .on(ListHarnessesCommand)
      .resolvesOnce({ harnesses: [summary], nextToken: 'more' })
      .resolves({ harnesses: [{ ...summary, harnessId: 'other' }] });

    // Act
    const { body } = await callRoute(routes, '/harnesses');

    // Assert
    expect(body?.harnesses).toMatchObject([{ id: HARNESS_ID, version: null }, { id: 'other' }]);
  });

  it('should answer a harness with the key of each tool', async () => {
    const { body } = await callRoute(routes, PAGE);
    expect(body?.harness).toMatchObject({
      name: 'support',
      model: { provider: 'BEDROCK', modelId: MODEL_ID },
      inference: { temperature: 0.5, topP: 0.4, maxTokens: null, additionalParams: {} },
      systemPrompt: 'You help.',
      tools: [
        { key: 'agentcore_browser:', name: 'web', arn: null },
        { key: 'inline_function:weather', name: 'weather', arn: null },
      ],
      memory: { type: 'EXISTING', arn: MEMORY_ARN },
      skills: [],
      hooks: [],
      networkMode: 'PUBLIC',
      vpc: null,
      maxTokens: null,
      truncationStrategy: 'summarization',
    });
  });

  it('should answer every kind of skill and hook', async () => {
    controlMock.on(GetHarnessCommand).resolves({
      harness: {
        ...HARNESS,
        skills: SKILLS.map(([skill]) => skill),
        hooks: HOOKS.map(([hook]) => hook),
      },
    });
    const { body } = await callRoute(routes, PAGE);
    expect(body?.harness).toMatchObject({
      skills: SKILLS.map(([, skill]) => skill),
      hooks: HOOKS.map(([, hook]) => hook),
    });
  });

  it('should create a harness with its model, tools and memory', async () => {
    // Arrange
    controlMock.on(CreateHarnessCommand).resolves({ harness: HARNESS });

    // Act
    const response = await callRoute(routes, '/harnesses', 'POST', {
      name: 'support',
      roleArn: ROLE_ARN,
      modelId: MODEL_ID,
      systemPrompt: 'You help.',
      tools: [{ type: 'agentcore_browser' }, { type: 'agentcore_gateway', id: GATEWAY_ID }],
      memory: { type: 'DISABLED' },
      maxIterations: 10,
    });

    // Assert
    expect(response.status).toBe(201);
    expect(controlMock.commandCalls(CreateHarnessCommand)[0]?.args[0].input).toEqual({
      harnessName: 'support',
      executionRoleArn: ROLE_ARN,
      model: { bedrockModelConfig: { modelId: MODEL_ID } },
      systemPrompt: [{ text: 'You help.' }],
      tools: [{ type: 'agentcore_browser', name: 'browser' }, GATEWAY_TOOL],
      skills: [],
      hooks: [],
      memory: { disabled: {} },
      environment: {
        agentCoreRuntimeEnvironment: { networkConfiguration: { networkMode: 'PUBLIC' } },
      },
      maxIterations: 10,
      maxTokens: undefined,
      timeoutSeconds: undefined,
    });
  });

  it('should create a harness with skills, hooks and a VPC', async () => {
    // Arrange
    controlMock.on(CreateHarnessCommand).resolves({ harness: HARNESS });

    // Act
    const response = await callRoute(routes, '/harnesses', 'POST', {
      name: 'support',
      roleArn: ROLE_ARN,
      modelId: MODEL_ID,
      skills: SKILLS.map(([, skill]) => skill),
      hooks: HOOKS.map(([, hook]) => hook),
      network: { mode: 'VPC', subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
    });

    // Assert
    expect(response.status, JSON.stringify(response.body)).toBe(201);
    expect(controlMock.commandCalls(CreateHarnessCommand)[0]?.args[0].input).toMatchObject({
      skills: SKILLS.map(([skill]) => skill),
      hooks: HOOKS.map(([hook]) => hook),
      environment: {
        agentCoreRuntimeEnvironment: {
          networkConfiguration: {
            networkMode: 'VPC',
            networkModeConfig: { subnets: ['subnet-1'], securityGroups: ['sg-1'] },
          },
        },
      },
    });
  });

  describe('PATCH /harnesses/:id', () => {
    it('should send only the changed setting', async () => {
      await callRoute(routes, PAGE, 'PATCH', { maxIterations: 5 });
      expect(JSON.parse(JSON.stringify(updateInput()))).toEqual({
        harnessId: HARNESS_ID,
        maxIterations: 5,
      });
    });

    it('should keep the settings of the model and of the memory that the form lacks', async () => {
      // Arrange
      const nextMemory = `${ARN_PREFIX}:memory/other-abcdefghij`;

      // Act
      await callRoute(routes, PAGE, 'PATCH', {
        modelId: 'amazon.nova-pro-v1:0',
        memory: { type: 'EXISTING', arn: nextMemory },
        loaded: { memory: { type: 'EXISTING', arn: MEMORY_ARN } },
      });

      // Assert
      expect(updateInput()).toMatchObject({
        model: {
          bedrockModelConfig: {
            modelId: 'amazon.nova-pro-v1:0',
            temperature: 0.5,
            topP: STORED_TOP_P,
          },
        },
        memory: {
          optionalValue: {
            agentCoreMemoryConfiguration: { arn: nextMemory, actorId: 'bob', messagesCount: 5 },
          },
        },
      });
    });

    it('should add and remove single tools and keep the others', async () => {
      await callRoute(routes, PAGE, 'PATCH', {
        tools: {
          add: [{ type: 'agentcore_gateway', id: GATEWAY_ID }],
          remove: ['agentcore_browser:'],
        },
      });
      expect(updateInput()?.tools).toEqual([WEATHER_TOOL, GATEWAY_TOOL]);
    });

    it('should add a tool only once when it was also added elsewhere', async () => {
      await callRoute(routes, PAGE, 'PATCH', {
        tools: { add: [{ type: 'agentcore_browser' }], remove: ['inline_function:weather'] },
      });
      expect(updateInput()?.tools).toHaveLength(1);
    });

    it('should replace and clear the skills and hooks', async () => {
      await callRoute(routes, PAGE, 'PATCH', {
        skills: [{ type: 'PATH', path: 'sum' }],
        hooks: [],
        loaded: { skills: [], hooks: [] },
      });
      expect(updateInput()).toMatchObject({ skills: [{ path: 'sum' }], hooks: [] });
      expect(updateInput()?.environment).toBeUndefined();
    });

    it('should keep the session times and file systems when the network changes', async () => {
      // Arrange
      const lifecycleConfiguration = { idleRuntimeSessionTimeout: 120, maxLifetime: 600 };
      const filesystemConfigurations = [{ sessionStorage: { mountPath: '/mnt/data' } }];
      const stored = HARNESS.environment?.agentCoreRuntimeEnvironment;
      controlMock.on(GetHarnessCommand).resolves({
        harness: {
          ...HARNESS,
          environment: {
            agentCoreRuntimeEnvironment: {
              ...stored,
              agentRuntimeArn: RUNTIME_ARN,
              agentRuntimeName: 'harness_support',
              agentRuntimeId: `harness_${HARNESS_ID}`,
              lifecycleConfiguration,
              filesystemConfigurations,
              networkConfiguration: {
                networkMode: 'VPC',
                networkModeConfig: { subnets: ['subnet-1'], securityGroups: ['sg-1'] },
              },
            },
          },
        },
      });

      // Act
      const response = await callRoute(routes, PAGE, 'PATCH', {
        network: { mode: 'PUBLIC' },
        loaded: {
          network: {
            networkMode: 'VPC',
            vpc: { subnetIds: ['subnet-1'], securityGroupIds: ['sg-1'] },
          },
        },
      });

      // Assert
      expect(response.status, JSON.stringify(response.body)).toBe(200);
      expect(updateInput()?.environment).toEqual({
        agentCoreRuntimeEnvironment: {
          lifecycleConfiguration,
          filesystemConfigurations,
          networkConfiguration: { networkMode: 'PUBLIC' },
        },
      });
    });

    it.each([
      [
        'model',
        { modelId: 'mine', loaded: { model: { provider: 'OPENAI', modelId: 'gpt-older' } } },
      ],
      ['system prompt', { systemPrompt: 'Mine', loaded: { systemPrompt: 'Older' } }],
      ['memory', { memory: { type: 'DISABLED' }, loaded: { memory: { type: 'MANAGED' } } }],
      ['skill list', { skills: [], loaded: { skills: [{ type: 'AWS', paths: [] }] } }],
      [
        'skill list of a new role',
        {
          roleArn: 'arn:aws:iam::000000000000:role/lc-new',
          loaded: { skills: [{ type: 'S3', uri: 's3://lc-skills/sum/' }] },
        },
      ],
      ['hook list', { hooks: [], loaded: { hooks: [HOOKS[0]?.[1]] } }],
      [
        'network',
        {
          network: { mode: 'PUBLIC' },
          loaded: { network: { networkMode: 'VPC', vpc: { subnetIds: [], securityGroupIds: [] } } },
        },
      ],
    ])('should refuse a %s that changed since the page was opened', async (_setting, body) => {
      const response = await callRoute(routes, PAGE, 'PATCH', body);
      expect(response.status).toBe(409);
      expect(response.body).toMatchObject({ error: { code: 'ChangedSinceOpened' } });
      expect(controlMock.commandCalls(UpdateHarnessCommand)).toHaveLength(0);
    });
  });

  it('should delete the managed memory only when asked to', async () => {
    controlMock.on(DeleteHarnessCommand).resolves({});
    await callRoute(routes, PAGE, 'DELETE');
    await callRoute(routes, `${PAGE}?withManagedMemory=true`, 'DELETE');
    const inputs = controlMock.commandCalls(DeleteHarnessCommand).map(({ args }) => args[0].input);
    expect(inputs).toEqual([
      { harnessId: HARNESS_ID, deleteManagedMemory: false },
      { harnessId: HARNESS_ID, deleteManagedMemory: true },
    ]);
  });

  describe('invocations', () => {
    async function* events(): AsyncGenerator<unknown> {
      yield { messageStart: { role: 'user' } };
      yield { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'repeated result' } } };
      yield { messageStart: { role: 'assistant' } };
      yield { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'Let me ' } } };
      yield { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'look.' } } };
      yield { contentBlockStop: { contentBlockIndex: 0 } };
      yield {
        contentBlockStart: {
          contentBlockIndex: 1,
          start: { toolUse: { toolUseId: 'use-2', name: 'weather', type: 'tool_use' } },
        },
      };
      yield { contentBlockDelta: { contentBlockIndex: 1, delta: { toolUse: { input: '{"a"' } } } };
      yield { contentBlockDelta: { contentBlockIndex: 1, delta: { toolUse: { input: ':1}' } } } };
      yield { messageStop: { stopReason: 'tool_use' } };
      yield {
        metadata: {
          usage: { inputTokens: 3, outputTokens: 7, totalTokens: 10 },
          metrics: { latencyMs: 12 },
        },
      };
    }

    function answerWith(stream: AsyncIterable<unknown>): void {
      dataMock
        .on(InvokeHarnessCommand)
        .resolves({ $metadata: {}, stream } as unknown as InvokeHarnessCommandOutput);
    }

    it('should send the new message and put the answer together', async () => {
      // Arrange
      answerWith(events());

      // Act
      const response = await callRoute(routes, `${PAGE}/invocations`, 'POST', {
        sessionId: SESSION_ID,
        toolResults: [{ toolUseId: 'use-1', text: 'Sunny' }],
      });

      // Assert
      expect(dataMock.commandCalls(InvokeHarnessCommand)[0]?.args[0].input).toEqual({
        harnessArn: HARNESS_ARN,
        runtimeSessionId: SESSION_ID,
        messages: [
          {
            role: 'user',
            content: [
              {
                toolResult: {
                  toolUseId: 'use-1',
                  content: [{ text: 'Sunny' }],
                  status: 'success',
                },
              },
            ],
          },
        ],
      });
      expect(response.body).toEqual({
        answer: {
          parts: [
            { type: 'TEXT', text: 'Let me look.' },
            {
              type: 'TOOL_USE',
              toolUseId: 'use-2',
              name: 'weather',
              input: '{"a":1}',
              isDenied: false,
            },
          ],
          stopReason: 'tool_use',
          inputTokens: 3,
          outputTokens: 7,
          totalTokens: 10,
          latencyMs: 12,
        },
      });
    });

    it('should send what this request does in another way than the harness', async () => {
      // Arrange
      answerWith(events());

      // Act
      const { status } = await callRoute(routes, `${PAGE}/invocations`, 'POST', {
        sessionId: SESSION_ID,
        text: 'Weather?',
        overrides: {
          model: { modelId: 'amazon.nova-pro-v1:0', topP: 0.4, additionalParams: { top_k: 5 } },
          systemPrompt: '',
          tools: {
            add: [{ type: 'agentcore_gateway', id: GATEWAY_ID }],
            remove: ['agentcore_browser:'],
          },
          skills: [{ type: 'S3', uri: 's3://lc-skills/sum/' }],
          maxIterations: 5,
          timeoutSeconds: 60,
        },
      });

      // Assert: the custom tool of the harness stays, with its schema
      expect(status).toBe(200);
      expect(dataMock.commandCalls(InvokeHarnessCommand)[0]?.args[0].input).toMatchObject({
        model: {
          bedrockModelConfig: {
            modelId: 'amazon.nova-pro-v1:0',
            topP: 0.4,
            additionalParams: { top_k: 5 },
          },
        },
        systemPrompt: [],
        tools: [
          WEATHER_TOOL,
          {
            type: 'agentcore_gateway',
            name: GATEWAY_ID,
            config: { agentCoreGateway: { gatewayArn: GATEWAY_ARN } },
          },
        ],
        skills: [{ s3: { uri: 's3://lc-skills/sum/' } }],
        maxIterations: 5,
        timeoutSeconds: 60,
      });
    });

    it.each([
      { length: 32, status: 400 },
      { length: 100, status: 200 },
      { length: 101, status: 400 },
    ])('should answer $status for a session ID of $length characters', async (expected) => {
      answerWith(events());
      const body = { sessionId: 'a'.repeat(expected.length), text: 'Hello' };
      const { status } = await callRoute(routes, `${PAGE}/invocations`, 'POST', body);
      expect(status).toBe(expected.status);
    });

    it.each([
      { model: { modelId: MODEL_ID, temperature: 2.1 } },
      { model: { modelId: MODEL_ID, topP: 1.1 } },
      { timeoutSeconds: 86_401 },
      { maxIterations: 0 },
    ])('should refuse the setting %j', async (overrides) => {
      const body = { sessionId: SESSION_ID, text: 'Hello', overrides };
      const { status } = await callRoute(routes, `${PAGE}/invocations`, 'POST', body);
      expect(status).toBe(400);
    });

    it('should answer what the hooks decided and which tool request one denied', async () => {
      // Arrange
      answerWith(
        (async function* () {
          yield { hookEvent: { name: 'guard', type: 'before_invocation', decision: 'allow' } };
          yield { messageStart: { role: 'assistant' } };
          yield {
            contentBlockStart: {
              contentBlockIndex: 0,
              start: { toolUse: { toolUseId: 'use-1', name: 'weather', type: 'tool_use' } },
            },
          };
          yield { messageStop: { stopReason: 'tool_use' } };
          const denied = { type: 'before_tool_call', decision: 'deny', reason: 'Not today' };
          yield { hookEvent: { name: 'ask', ...denied } };
          yield { messageStart: { role: 'user' } };
          yield {
            contentBlockStart: {
              contentBlockIndex: 0,
              start: { toolResult: { toolUseId: 'use-1', status: 'error' } },
            },
          };
          yield { messageStart: { role: 'assistant' } };
          yield { contentBlockDelta: { contentBlockIndex: 0, delta: { text: 'No tool then.' } } };
          yield { messageStop: { stopReason: 'end_turn' } };
        })(),
      );

      // Act
      const { body } = await callRoute(routes, `${PAGE}/invocations`, 'POST', {
        sessionId: SESSION_ID,
        text: 'Weather?',
      });

      // Assert
      expect(body?.answer).toMatchObject({
        parts: [
          {
            type: 'HOOK',
            name: 'guard',
            event: 'BEFORE_INVOCATION',
            decision: 'allow',
            reason: null,
          },
          { type: 'TOOL_USE', toolUseId: 'use-1', isDenied: true },
          {
            type: 'HOOK',
            name: 'ask',
            event: 'BEFORE_TOOL_CALL',
            decision: 'deny',
            reason: 'Not today',
          },
          { type: 'TEXT', text: 'No tool then.' },
        ],
        stopReason: 'end_turn',
      });
    });

    it('should pass on an error that arrives in the stream', async () => {
      // Arrange
      answerWith(
        // eslint-disable-next-line require-yield
        (async function* () {
          throw new RuntimeClientError({ message: 'The skill was refused.', $metadata: {} });
        })(),
      );

      // Act
      const response = await callRoute(routes, `${PAGE}/invocations`, 'POST', {
        sessionId: SESSION_ID,
        text: 'Hello',
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: { error: { code: 'RuntimeClientError', message: 'The skill was refused.' } },
      });
    });

    it('should pass on an error that is the first event of the stream', async () => {
      // Arrange: the SDK throws it before it hands out the stream, without a status
      const message = 'The role may not list the bucket.';
      dataMock.on(InvokeHarnessCommand).rejects(new RuntimeClientError({ message, $metadata: {} }));

      // Act
      const response = await callRoute(routes, `${PAGE}/invocations`, 'POST', {
        sessionId: SESSION_ID,
        text: 'Hello',
      });

      // Assert
      expect(response).toEqual({
        status: 400,
        body: { error: { code: 'RuntimeClientError', message } },
      });
    });

    it('should end a session on the runtime of the harness', async () => {
      dataMock.on(StopRuntimeSessionCommand).resolves({});
      const response = await callRoute(routes, `${PAGE}/sessions/${SESSION_ID}`, 'DELETE');
      expect(response.status).toBe(204);
      expect(dataMock.commandCalls(StopRuntimeSessionCommand)[0]?.args[0].input).toEqual({
        agentRuntimeArn: RUNTIME_ARN,
        runtimeSessionId: SESSION_ID,
      });
    });
  });
});
