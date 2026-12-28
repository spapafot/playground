import { randomUUID } from 'node:crypto';
import { GetHarnessCommand, UpdateHarnessCommand } from '@aws-sdk/client-bedrock-agentcore-control';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
  deleteLiveHarness,
  deleteLiveRole,
  liveControlClient,
  sendLive,
  underscoreName,
  waitFor,
} from '../agentcore-live-helpers.js';
import type { HarnessAnswerDto } from './harness-invocations-service.js';
import type { HarnessDto } from './harnesses-service.js';

const TEST_TIMEOUT_MS = 60_000;
const MODEL_ID = 'amazon.nova-micro-v1:0';
/** Of a bucket that does not exist: the harness goes on without the skill. */
const SKILL_URI = 's3://lc-ac-no-bucket/skill/';

describeLive('AgentCore harnesses (live)', () => {
  const roleName = uniqueName('lc-ac-harness-role');
  let harness: HarnessDto;
  let strayMemoryPath: string | undefined;

  async function readReady(): Promise<HarnessDto> {
    return waitFor(
      async () => (await sendLive(`/harnesses/${harness.id}`)).body?.harness as HarnessDto,
      ({ status }) => status === 'READY',
    );
  }

  async function change(body: unknown) {
    const response = await sendLive(`/harnesses/${harness.id}`, 'PATCH', body);
    await readReady();
    return response;
  }

  beforeAll(async () => {
    // As the form does it: a role that may not list the bucket stops each invocation
    const role = await sendLive('/service-roles', 'POST', { roleName, skillS3Uris: [SKILL_URI] });
    const created = await sendLive('/harnesses', 'POST', {
      name: underscoreName('lc_ac_harness'),
      roleArn: (role.body?.role as { arn: string }).arn,
      modelId: MODEL_ID,
      systemPrompt: 'You help.',
      tools: [{ type: 'agentcore_code_interpreter' }],
      maxIterations: 10,
    });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    harness = created.body?.harness as HarnessDto;
    harness = await readReady();
  }, TEST_TIMEOUT_MS);

  afterAll(async () => {
    await deleteLiveHarness(harness);
    // The service deletes only a memory that the harness still manages
    if (strayMemoryPath) await sendLive(strayMemoryPath, 'DELETE');
    await deleteLiveRole(roleName);
  });

  it(
    'should change single settings, keep the others and refuse an outdated prompt',
    async () => {
      // Arrange: a setting that Playground does not have
      await liveControlClient().send(
        new UpdateHarnessCommand({
          harnessId: harness.id,
          environmentVariables: { STAGE: 'dev' },
          model: { bedrockModelConfig: { modelId: MODEL_ID, temperature: 0.5 } },
        }),
      );
      await readReady();

      // Act
      const changed = await change({
        modelId: 'amazon.nova-pro-v1:0',
        tools: { add: [{ type: 'agentcore_browser' }], remove: ['agentcore_code_interpreter:'] },
      });
      const outdatedModel = await change({
        modelId: MODEL_ID,
        loaded: { model: { provider: 'BEDROCK', modelId: MODEL_ID } },
      });
      const outdated = await change({
        systemPrompt: 'Mine',
        loaded: { systemPrompt: 'An older prompt' },
      });
      const cleared = await change({ systemPrompt: '', loaded: { systemPrompt: 'You help.' } });

      // Assert
      expect(changed.status, JSON.stringify(changed.body)).toBe(200);
      expect(outdatedModel.status).toBe(409);
      expect(outdated.status).toBe(409);
      expect(cleared.status, JSON.stringify(cleared.body)).toBe(200);
      const after = await readReady();
      expect(after).toMatchObject({
        model: { provider: 'BEDROCK', modelId: 'amazon.nova-pro-v1:0' },
        tools: [{ key: 'agentcore_browser:' }],
        systemPrompt: '',
        maxIterations: 10,
        memory: { type: 'MANAGED' },
      });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should keep the managed memory that a harness no longer uses, and connect it again',
    async () => {
      // Arrange
      const memory = { type: 'MANAGED', arn: harness.memory?.arn ?? null };
      const memoryPath = `/memories/${memory.arn?.split('/').at(-1)}`;

      // Act
      const switchedOff = await change({ memory: { type: 'DISABLED' }, loaded: { memory } });
      const kept = await sendLive(memoryPath);
      const outdated = await change({ memory: { type: 'DISABLED' }, loaded: { memory } });
      const connected = await change({
        memory: { type: 'EXISTING', arn: memory.arn },
        loaded: { memory: { type: 'DISABLED', arn: null } },
      });

      // Assert
      expect(switchedOff.status, JSON.stringify(switchedOff.body)).toBe(200);
      expect(kept.body).toMatchObject({ memory: { arn: memory.arn, status: 'ACTIVE' } });
      expect(outdated.status).toBe(409);
      expect(connected.status, JSON.stringify(connected.body)).toBe(200);
      expect((await readReady()).memory).toEqual({ type: 'EXISTING', arn: memory.arn });
      strayMemoryPath = memoryPath;
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should save skills, hooks and a network, and keep the settings beside them',
    async () => {
      // Arrange: session times that Playground has no field for
      const lifecycleConfiguration = { idleRuntimeSessionTimeout: 120, maxLifetime: 600 };
      await liveControlClient().send(
        new UpdateHarnessCommand({
          harnessId: harness.id,
          environment: { agentCoreRuntimeEnvironment: { lifecycleConfiguration } },
        }),
      );
      await readReady();
      const skills = [
        { type: 'S3', uri: SKILL_URI },
        {
          type: 'GIT',
          url: 'https://git.example.com/skills.git',
          path: 'sum',
          credentialArn: null,
          username: null,
        },
        { type: 'PATH', path: '/opt/skills' },
        { type: 'AWS', paths: [] },
      ];
      const functionArn = 'arn:aws:lambda:us-east-1:000000000000:function:lc-ac-missing';
      const topicArn = 'arn:aws:sns:us-east-1:000000000000:lc-ac-missing';
      const hooks = [
        {
          name: 'guard',
          event: 'BEFORE_INVOCATION',
          target: { type: 'LAMBDA', arn: functionArn, timeoutSeconds: 5, failureMode: 'deny' },
        },
        { name: 'log', event: 'AFTER_TOOL_CALL', target: { type: 'SNS', arn: topicArn } },
      ];
      const vpc = { subnetIds: ['subnet-0a1b2c3d'], securityGroupIds: ['sg-0a1b2c3d'] };
      const isPublic = { networkMode: 'PUBLIC', vpc: null };

      // Act
      const saved = await change({
        skills,
        hooks,
        network: { mode: 'VPC', ...vpc },
        loaded: { skills: [], hooks: [], network: isPublic },
      });
      const stored = await readReady();
      const { harness: raw } = await liveControlClient().send(
        new GetHarnessCommand({ harnessId: harness.id }),
      );
      const outdated = await Promise.all(
        [
          { skills: [], loaded: { skills: [] } },
          { hooks: [], loaded: { hooks: [] } },
          { network: { mode: 'PUBLIC' }, loaded: { network: isPublic } },
        ].map((body) => sendLive(`/harnesses/${harness.id}`, 'PATCH', body)),
      );
      const stopped = await sendLive(`/harnesses/${harness.id}/invocations`, 'POST', {
        sessionId: randomUUID(),
        text: 'Hello',
      });
      const cleared = await change({
        skills: [],
        hooks: [],
        network: { mode: 'PUBLIC' },
        loaded: { skills, hooks, network: { networkMode: 'VPC', vpc } },
      });

      // Assert
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      expect(stored).toMatchObject({ skills, hooks, networkMode: 'VPC', vpc });
      expect(raw?.environment?.agentCoreRuntimeEnvironment).toMatchObject({
        lifecycleConfiguration,
      });
      expect(outdated.map(({ status }) => status)).toEqual([409, 409, 409]);
      expect(stopped.body?.answer).toMatchObject({
        parts: [{ type: 'HOOK', name: 'guard', event: 'BEFORE_INVOCATION', decision: 'deny' }],
        stopReason: 'hook_stopped',
      });
      expect(cleared.status, JSON.stringify(cleared.body)).toBe(200);
      expect(await readReady()).toMatchObject({ skills: [], hooks: [], ...isPublic });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should ask for a tool and answer once it has the result',
    async () => {
      // Arrange
      // The longest one that a harness takes
      const sessionId = randomUUID().padEnd(100, 'a');
      const ask = async (message: object) => {
        const path = `/harnesses/${harness.id}/invocations`;
        const { status, body } = await sendLive(path, 'POST', { sessionId, ...message });
        expect(status, JSON.stringify(body)).toBe(200);
        return body?.answer as HarnessAnswerDto;
      };

      // Act
      const first = await ask({ text: 'Weather in Athens?' });
      const [request] = first.parts;
      const toolUseId = request?.type === 'TOOL_USE' ? request.toolUseId : '';
      const second = await ask({ toolResults: [{ toolUseId, text: 'Sunny' }] });
      const stored = await readReady();
      const tools = { add: [], remove: stored.tools.map(({ key }) => key) };
      const model = { modelId: 'amazon.nova-pro-v1:0', maxTokens: 5 };
      const overridden = await ask({ text: 'Hello', overrides: { model, tools } });
      const ended = await sendLive(`/harnesses/${harness.id}/sessions/${sessionId}`, 'DELETE');

      // Assert
      expect(first.stopReason).toBe('tool_use');
      expect(second.parts).toEqual([
        { type: 'TEXT', text: expect.stringContaining('No language model runs in this emulator') },
      ]);
      expect(second.parts[0]).toMatchObject({ text: expect.stringContaining('Sunny') });
      expect(overridden).toMatchObject({
        parts: [{ type: 'TEXT', text: 'No language model runs in' }],
        stopReason: 'max_tokens',
        outputTokens: 5,
      });
      expect(ended.status).toBe(204);
    },
    TEST_TIMEOUT_MS,
  );
});
