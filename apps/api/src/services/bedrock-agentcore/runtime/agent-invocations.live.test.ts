import { randomUUID } from 'node:crypto';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import {
  deleteLiveRole,
  liveS3Client,
  sendLive,
  underscoreName,
  waitFor,
} from '../agentcore-live-helpers.js';
import type { AgentRuntimeDto } from './agent-runtimes-service.js';

const TEST_TIMEOUT_MS = 60_000;
/** Long enough for the call to reach the agent, and far shorter than the agent may run. */
const CANCEL_AFTER_MS = 500;
const CODE_KEY = 'agent.zip';
const AGENT_CODE = `from bedrock_agentcore.runtime import BedrockAgentCoreApp

app = BedrockAgentCoreApp()

@app.entrypoint
def invoke(payload):
    while payload.get("endless"):
        pass
    return {"result": "Hi " + payload["prompt"]}

if __name__ == "__main__":
    app.run()
`;

describeLive('AgentCore agent invocations (live)', () => {
  const roleName = uniqueName('lc-ac-invoke-role');
  const bucket = uniqueName('lc-ac-invoke');
  let agentId = '';

  beforeAll(async () => {
    await liveS3Client().send(new CreateBucketCommand({ Bucket: bucket }));
    await liveS3Client().send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: CODE_KEY,
        Body: zipSync({ 'main.py': strToU8(AGENT_CODE) }),
      }),
    );
    const role = await sendLive('/service-roles', 'POST', { roleName });
    const created = await sendLive('/agent-runtimes', 'POST', {
      name: underscoreName('lc_ac_invoke'),
      roleArn: (role.body?.role as { arn: string }).arn,
      source: {
        type: 'CODE',
        bucket,
        key: CODE_KEY,
        runtime: 'PYTHON_3_13',
        entryPoint: ['main.py'],
      },
    });
    agentId = (created.body?.agentRuntime as AgentRuntimeDto).id;
    await waitFor(
      async () =>
        (await sendLive(`/agent-runtimes/${agentId}`)).body?.agentRuntime as AgentRuntimeDto,
      (runtime) => runtime.status === 'READY',
    );
  }, TEST_TIMEOUT_MS);

  afterAll(async () => {
    await sendLive(`/agent-runtimes/${agentId}`, 'DELETE');
    await liveS3Client().send(new DeleteObjectCommand({ Bucket: bucket, Key: CODE_KEY }));
    await liveS3Client().send(new DeleteBucketCommand({ Bucket: bucket }));
    await deleteLiveRole(roleName);
  });

  it(
    "should answer what the agent's code returns, name its error and end the session",
    async () => {
      // Arrange
      const sessionId = randomUUID();
      const invoke = (payload: string) =>
        sendLive(`/agent-runtimes/${agentId}/invocations`, 'POST', {
          endpoint: 'DEFAULT',
          sessionId,
          payload,
        });

      // Act
      const answered = await invoke('{"prompt":"Bob"}');
      const failed = await invoke('{"question":"Bob"}');
      const session = `/agent-runtimes/${agentId}/sessions/${sessionId}?endpoint=DEFAULT`;
      const ended = await sendLive(session, 'DELETE');

      // Assert
      expect(answered.body?.answer).toMatchObject({
        sessionId,
        contentType: 'application/json',
        text: '{"result": "Hi Bob"}',
      });
      expect(failed.status).toBe(400);
      expect(JSON.stringify(failed.body)).toContain('RuntimeClientError');
      expect(ended.status).toBe(204);
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should stop waiting for an agent when the request is canceled',
    async () => {
      const path = `/api/bedrock-agentcore/agent-runtimes/${agentId}/invocations`;
      const response = await liveApp().request(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: 'DEFAULT',
          sessionId: randomUUID(),
          payload: '{"endless":true}',
        }),
        signal: AbortSignal.timeout(CANCEL_AFTER_MS),
      });
      // An answer or an error of the agent would have a body
      expect(response.status).toBe(204);
    },
    TEST_TIMEOUT_MS,
  );
});
