import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type {
  AgentRuntimeDto,
  AgentRuntimeEndpointDto,
  AgentRuntimeSummaryDto,
} from './agent-runtimes-service.js';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 300;
/** Runtimes settle in about half a second, endpoints and deletes in about 3 seconds. */
const SETTLE_TIMEOUT_MS = 15_000;
const TEST_TIMEOUT_MS = 60_000;
const RANDOM_SUFFIX_LENGTH = 6;
const IMAGE_V1 = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-agentcore-runtime-live:v1';
const IMAGE_V2 = '000000000000.dkr.ecr.us-east-1.amazonaws.com/lc-agentcore-runtime-live:v2';
const AGENTCORE_PATH = '/bedrock-agentcore';

/** uniqueName joins with "-", which runtime and endpoint names do not allow. */
function underscoreName(prefix: string): string {
  const random = Math.random()
    .toString(36)
    .slice(2, 2 + RANDOM_SUFFIX_LENGTH);
  return `${prefix}_${Date.now().toString(36)}_${random}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describeLive('AgentCore agent runtimes (live)', () => {
  const app = liveApp();
  const roleName = uniqueName('lc-agentcore-runtime-role');
  const createdRuntimeIds: string[] = [];
  let roleArn = '';

  async function send(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: text ? (JSON.parse(text) as unknown) : null };
  }

  function runtimePath(id: string, suffix = ''): string {
    return `${AGENTCORE_PATH}/agent-runtimes/${encodeURIComponent(id)}${suffix}`;
  }

  async function createRuntime(name: string, extra: Record<string, unknown> = {}) {
    const response = await send(`${AGENTCORE_PATH}/agent-runtimes`, 'POST', {
      name,
      containerUri: IMAGE_V1,
      roleArn,
      ...extra,
    });
    expect(response.status, JSON.stringify(response.body)).toBe(HTTP_CREATED);
    const { agentRuntime } = response.body as { agentRuntime: AgentRuntimeDto };
    createdRuntimeIds.push(agentRuntime.id);
    return agentRuntime;
  }

  async function waitFor<Value>(
    read: () => Promise<Value>,
    isDone: (value: Value) => boolean,
  ): Promise<Value> {
    const deadline = Date.now() + SETTLE_TIMEOUT_MS;
    for (;;) {
      const value = await read();
      if (isDone(value) || Date.now() > deadline) return value;
      await sleep(POLL_INTERVAL_MS);
    }
  }

  async function readRuntime(id: string, version?: string): Promise<AgentRuntimeDto> {
    const query = version ? `?version=${version}` : '';
    const response = await send(runtimePath(id, query));
    expect(response.status, JSON.stringify(response.body)).toBe(HTTP_OK);
    return (response.body as { agentRuntime: AgentRuntimeDto }).agentRuntime;
  }

  async function readEndpoint(id: string, name: string): Promise<AgentRuntimeEndpointDto> {
    const response = await send(runtimePath(id, `/endpoints/${name}`));
    expect(response.status, JSON.stringify(response.body)).toBe(HTTP_OK);
    return (response.body as { endpoint: AgentRuntimeEndpointDto }).endpoint;
  }

  beforeAll(async () => {
    const role = await send(`${AGENTCORE_PATH}/service-roles`, 'POST', { roleName });
    expect(role.status, JSON.stringify(role.body)).toBe(HTTP_CREATED);
    roleArn = (role.body as { role: { arn: string } }).role.arn;
  });

  afterAll(async () => {
    for (const id of createdRuntimeIds) {
      const listed = await send(runtimePath(id, '/endpoints'));
      const endpoints = (listed.body as { endpoints?: AgentRuntimeEndpointDto[] }).endpoints ?? [];
      for (const endpoint of endpoints.filter((candidate) => candidate.name !== 'DEFAULT')) {
        await send(runtimePath(id, `/endpoints/${endpoint.name}`), 'DELETE');
      }
      await send(runtimePath(id), 'DELETE');
    }
    await send(`/iam/roles/${roleName}`, 'DELETE');
  });

  it(
    'should create a runtime, keep each version and move DEFAULT to the latest',
    async () => {
      // Arrange
      const name = underscoreName('lc_agentcore_runtime');
      const created = await createRuntime(name, {
        description: 'Playground live test',
        serverProtocol: 'MCP',
        environmentVariables: { MODEL: 'haiku' },
      });

      // Act
      const ready = await waitFor(
        () => readRuntime(created.id),
        (runtime) => runtime.status === 'READY',
      );
      const updated = await send(runtimePath(created.id), 'PUT', {
        description: 'Playground live test v2',
        containerUri: IMAGE_V2,
        roleArn,
        serverProtocol: 'A2A',
        environmentVariables: { MODEL: 'sonnet', STAGE: 'live' },
      });

      // Assert
      expect(ready).toMatchObject({
        name,
        version: '1',
        containerUri: IMAGE_V1,
        roleArn,
        networkMode: 'PUBLIC',
        serverProtocol: 'MCP',
        environmentVariables: { MODEL: 'haiku' },
        idleSessionTimeoutSeconds: 900,
        maxLifetimeSeconds: 28800,
      });
      expect(ready.id.startsWith(`${name}-`)).toBe(true);
      expect(updated.status, JSON.stringify(updated.body)).toBe(HTTP_OK);
      expect((updated.body as { agentRuntime: AgentRuntimeDto }).agentRuntime.version).toBe('2');

      const latest = await waitFor(
        () => readRuntime(created.id),
        (runtime) => runtime.status === 'READY',
      );
      expect(latest).toMatchObject({
        version: '2',
        containerUri: IMAGE_V2,
        serverProtocol: 'A2A',
        description: 'Playground live test v2',
        environmentVariables: { MODEL: 'sonnet', STAGE: 'live' },
      });
      const first = await readRuntime(created.id, '1');
      expect(first).toMatchObject({ version: '1', containerUri: IMAGE_V1, serverProtocol: 'MCP' });
      expect((await send(runtimePath(created.id, '?version=9'))).status).toBe(HTTP_NOT_FOUND);

      const listed = await send(`${AGENTCORE_PATH}/agent-runtimes`);
      const runtimes = (listed.body as { agentRuntimes: AgentRuntimeSummaryDto[] }).agentRuntimes;
      expect(runtimes.find((runtime) => runtime.id === created.id)).toMatchObject({
        name,
        version: '2',
      });
      const defaultEndpoint = await waitFor(
        () => readEndpoint(created.id, 'DEFAULT'),
        (endpoint) => endpoint.status === 'READY' && endpoint.liveVersion === '2',
      );
      expect(defaultEndpoint).toMatchObject({ liveVersion: '2', targetVersion: '2' });
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should add and move an endpoint, and delete the runtime only once it is gone',
    async () => {
      // Arrange
      const runtime = await createRuntime(underscoreName('lc_agentcore_runtime'));
      await waitFor(
        () => readRuntime(runtime.id),
        (current) => current.status === 'READY',
      );
      const updated = await send(runtimePath(runtime.id), 'PUT', {
        containerUri: IMAGE_V2,
        roleArn,
      });
      expect(updated.status, JSON.stringify(updated.body)).toBe(HTTP_OK);
      const endpointName = underscoreName('lc_agentcore_runtime_ep');

      // Act
      const created = await send(runtimePath(runtime.id, '/endpoints'), 'POST', {
        name: endpointName,
        version: '1',
        description: 'Pinned to the first version',
      });
      const ready = await waitFor(
        () => readEndpoint(runtime.id, endpointName),
        (endpoint) => endpoint.status === 'READY',
      );
      const moved = await send(runtimePath(runtime.id, `/endpoints/${endpointName}`), 'PUT', {
        version: '2',
      });
      const live = await waitFor(
        () => readEndpoint(runtime.id, endpointName),
        (endpoint) => endpoint.status === 'READY' && endpoint.liveVersion === '2',
      );
      const refused = await send(runtimePath(runtime.id), 'DELETE');
      const endpointDeleted = await send(
        runtimePath(runtime.id, `/endpoints/${endpointName}`),
        'DELETE',
      );
      const runtimeDeleted = await send(runtimePath(runtime.id), 'DELETE');

      // Assert
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      expect((created.body as { endpoint: AgentRuntimeEndpointDto }).endpoint).toMatchObject({
        name: endpointName,
        targetVersion: '1',
        description: 'Pinned to the first version',
      });
      expect(ready).toMatchObject({ liveVersion: '1', targetVersion: '1' });
      expect(moved.status, JSON.stringify(moved.body)).toBe(HTTP_OK);
      expect(live).toMatchObject({ liveVersion: '2', targetVersion: '2' });
      expect(refused.status).toBe(HTTP_CONFLICT);
      expect(refused.body).toMatchObject({ error: { code: 'ConflictException' } });
      expect(endpointDeleted.status).toBe(HTTP_NO_CONTENT);
      expect((await send(runtimePath(runtime.id, `/endpoints/${endpointName}`))).status).toBe(
        HTTP_NOT_FOUND,
      );
      expect(runtimeDeleted.status, JSON.stringify(runtimeDeleted.body)).toBe(HTTP_NO_CONTENT);
      const gone = await waitFor(
        () => send(runtimePath(runtime.id)),
        (response) => response.status === HTTP_NOT_FOUND,
      );
      expect(gone.status).toBe(HTTP_NOT_FOUND);
      createdRuntimeIds.splice(createdRuntimeIds.indexOf(runtime.id), 1);
    },
    TEST_TIMEOUT_MS,
  );

  it('should answer 409 for a name that is taken and 400 for a role AgentCore cannot assume', async () => {
    // Arrange
    const name = underscoreName('lc_agentcore_runtime');
    await createRuntime(name);

    // Act
    const duplicate = await send(`${AGENTCORE_PATH}/agent-runtimes`, 'POST', {
      name,
      containerUri: IMAGE_V1,
      roleArn,
    });
    const missingRole = await send(`${AGENTCORE_PATH}/agent-runtimes`, 'POST', {
      name: underscoreName('lc_agentcore_runtime'),
      containerUri: IMAGE_V1,
      roleArn: 'arn:aws:iam::000000000000:role/lc-agentcore-runtime-missing',
    });

    // Assert
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    expect(missingRole.status).toBe(HTTP_BAD_REQUEST);
    expect(missingRole.body).toMatchObject({ error: { code: 'ValidationException' } });
  });
});
