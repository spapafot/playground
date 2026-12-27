import { randomUUID } from 'node:crypto';
import { UpdateHarnessCommand } from '@aws-sdk/client-bedrock-agentcore-control';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, uniqueName } from '../../../test/live-emulator.js';
import {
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
    const role = await sendLive('/service-roles', 'POST', { roleName });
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
    await sendLive(`/harnesses/${harness.id}?withManagedMemory=true`, 'DELETE');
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
    'should ask for a tool and answer once it has the result',
    async () => {
      // Arrange
      const sessionId = randomUUID();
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
      const ended = await sendLive(`/harnesses/${harness.id}/sessions/${sessionId}`, 'DELETE');

      // Assert
      expect(first.stopReason).toBe('tool_use');
      expect(second.parts).toEqual([
        { type: 'TEXT', text: expect.stringContaining('No language model runs in this emulator') },
      ]);
      expect(second.parts[0]).toMatchObject({ text: expect.stringContaining('Sunny') });
      expect(ended.status).toBe(204);
    },
    TEST_TIMEOUT_MS,
  );
});
