import {
  DeletePolicyCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  DetachRolePolicyCommand,
  IAMClient,
  ListAttachedRolePoliciesCommand,
  ListRolePoliciesCommand,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import https from 'node:https';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { FunctionCode } from './code/code-service.js';
import type { FunctionConfiguration, FunctionDetail } from './functions/function-mappers.js';
import type { InvocationResult } from './invocations/invocations-service.js';
import type { FunctionPolicy, PolicyStatement } from './permissions/permissions-service.js';
import type { RecentInvocation } from './monitoring/recent-invocations.js';
import type { EventSourceMapping } from './triggers/event-source-mappings-service.js';
import type { FunctionAlias } from './versions/aliases-service.js';
import type { MetricSeries } from './monitoring/function-metrics.js';

const NAME_PREFIX = 'lc-lambda-live';
const LIVE_TEST_TIMEOUT_MS = 90_000;
const LOG_POLL_ATTEMPTS = 20;
const LOG_POLL_INTERVAL_MS = 500;
const METRICS_DEADLINE_MS = 30_000;
const METRICS_PERIOD_SECONDS = 60;
const METRICS_WINDOW_MS = 3_600_000;
const MS_PER_SECOND = 1000;
const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
// The body the Node.js starter code returns
const STARTER_BODY = JSON.stringify('Hello from Lambda!');

const app = liveApp();
const config = loadConfig();
const connection = new EmulatorConnection(config);
const getIamClient = new ClientFactory(config, connection).provider(
  'lambda-live-iam',
  (baseConfig) => new IAMClient(baseConfig),
);
const createdFunctions: string[] = [];
const createdQueues: string[] = [];

function functionPath(functionName: string, suffix = ''): string {
  return `/api/lambda/functions/${encodeURIComponent(functionName)}${suffix}`;
}

function sendJson(path: string, method: string, body: unknown) {
  return app.request(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<T>(response: Response, status = 200): Promise<T> {
  expect(response.status, await response.clone().text()).toBe(status);
  return (await response.json()) as T;
}

/** Calls a function URL the way a browser page on another site would, with its Origin. */
function getUrl(
  url: string,
  headers: Record<string, string> = {},
): Promise<{ status: number; allowOrigin: string | undefined; body: string }> {
  return new Promise((resolve, reject) => {
    const request = https.get(
      url,
      { agent: connection.getSession().httpsAgent, headers },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (body += chunk));
        response.on('end', () =>
          resolve({
            status: response.statusCode ?? 0,
            allowOrigin: response.headers['access-control-allow-origin'] as string | undefined,
            body,
          }),
        );
      },
    );
    request.on('error', reject);
  });
}

async function createFunction(runtime: string): Promise<FunctionDetail> {
  const functionName = uniqueName(NAME_PREFIX);
  createdFunctions.push(functionName);
  const response = await sendJson('/api/lambda/functions', 'POST', {
    functionName,
    runtime,
    architecture: 'x86_64',
    executionRole: { type: 'create' },
  });
  return (await readJson<{ function: FunctionDetail }>(response, HTTP_CREATED)).function;
}

async function invoke(functionName: string, payload = '{}'): Promise<InvocationResult> {
  const response = await sendJson(functionPath(functionName, '/invoke'), 'POST', { payload });
  return (await readJson<{ result: InvocationResult }>(response)).result;
}

async function deploy(functionName: string, path: string, content: string): Promise<void> {
  const response = await sendJson(functionPath(functionName, '/code'), 'PUT', {
    files: [{ path, content }],
  });
  await readJson<{ function: FunctionDetail }>(response);
}

/** Log events reach CloudWatch Logs shortly after the invocation, not within it. */
async function waitForInvocations(functionName: string, count: number) {
  let invocations: RecentInvocation[] = [];
  for (let attempt = 0; attempt < LOG_POLL_ATTEMPTS; attempt += 1) {
    const response = await app.request(functionPath(functionName, '/invocations'));
    invocations = (await readJson<{ invocations: RecentInvocation[] }>(response)).invocations;
    if (invocations.length >= count) break;
    await new Promise((resolve) => setTimeout(resolve, LOG_POLL_INTERVAL_MS));
  }
  return invocations;
}

function metricTotal(metrics: MetricSeries[], id: string): number {
  const points = metrics.find((metric) => metric.id === id)?.points ?? [];
  return points.reduce((sum, point) => sum + point.value, 0);
}

/** Polls the metrics route until Invocations adds up to `count` or the deadline passes. */
async function waitForInvocationMetrics(
  functionName: string,
  count: number,
): Promise<MetricSeries[]> {
  const deadline = Date.now() + METRICS_DEADLINE_MS;
  let metrics: MetricSeries[] = [];
  while (Date.now() < deadline) {
    // The end lies a period ahead so the current, still open minute is included
    const endTime = Date.now() + METRICS_PERIOD_SECONDS * MS_PER_SECOND;
    const startTime = endTime - METRICS_WINDOW_MS;
    const query = `startTime=${startTime}&endTime=${endTime}&period=${METRICS_PERIOD_SECONDS}`;
    const response = await app.request(functionPath(functionName, `/metrics?${query}`));
    metrics = (await readJson<{ metrics: MetricSeries[] }>(response)).metrics;
    if (metricTotal(metrics, 'invocations') >= count) break;
    await new Promise((resolve) => setTimeout(resolve, LOG_POLL_INTERVAL_MS));
  }
  return metrics;
}

function roleNameOf(roleArn: string): string {
  return roleArn.split('/').pop() ?? '';
}

async function deleteRole(roleName: string): Promise<void> {
  const iam = getIamClient();
  const inline = await iam.send(new ListRolePoliciesCommand({ RoleName: roleName }));
  for (const policyName of inline.PolicyNames ?? []) {
    await iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: policyName }));
  }
  const attached = await iam.send(new ListAttachedRolePoliciesCommand({ RoleName: roleName }));
  for (const { PolicyArn: policyArn } of attached.AttachedPolicies ?? []) {
    await iam.send(new DetachRolePolicyCommand({ RoleName: roleName, PolicyArn: policyArn }));
    await iam.send(new DeletePolicyCommand({ PolicyArn: policyArn }));
  }
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

afterAll(async () => {
  for (const functionName of createdFunctions) {
    const response = await app.request(functionPath(functionName));
    if (response.ok) {
      const { function: detail } = (await response.json()) as { function: FunctionDetail };
      await app.request(functionPath(functionName), { method: 'DELETE' });
      await deleteRole(roleNameOf(detail.role)).catch(() => undefined);
    }
    // Invocations create the function's log group, which DeleteFunction leaves behind
    await app.request(
      `/api/cloudwatch/log-groups/${encodeURIComponent(`/aws/lambda/${functionName}`)}`,
      { method: 'DELETE' },
    );
  }
  for (const queueName of createdQueues) {
    await app.request(`/api/sqs/queues/${queueName}`, { method: 'DELETE' });
  }
}, LIVE_TEST_TIMEOUT_MS);

describeLive('Lambda against the emulator', () => {
  it.each([
    [
      'nodejs22.x',
      'index.mjs',
      "export const handler = async (event) => { console.log('MARKER', JSON.stringify(event)); return { ok: true }; };\n",
    ],
    [
      'python3.13',
      'lambda_function.py',
      "import json\n\ndef lambda_handler(event, context):\n    print('MARKER', json.dumps(event))\n    return {'ok': True}\n",
    ],
  ])(
    'should create, invoke, edit and deploy a %s function whose logs reach CloudWatch Logs',
    async (runtime, handlerFile, changedCode) => {
      // Arrange
      const created = await createFunction(runtime);
      const { functionName } = created;
      expect(created.state).toBe('Active');
      expect(created.role).toContain(`${functionName}-role-`);

      // Act
      const first = await invoke(functionName);
      const codeResponse = await app.request(functionPath(functionName, '/code'));
      const { code } = await readJson<{ code: FunctionCode }>(codeResponse);
      await deploy(functionName, handlerFile, changedCode);
      const second = await invoke(functionName, '{"from":"live test"}');
      const invocations = await waitForInvocations(functionName, 2);

      // Assert
      expect(JSON.parse(first.payload)).toMatchObject({ statusCode: 200 });
      expect(first.payload).toContain('Hello from Lambda!');
      expect(first.logTail).toMatch(/START RequestId/);
      expect(first.report?.durationMs).toEqual(expect.any(Number));
      expect(code.files.map((file) => file.path)).toEqual([handlerFile]);
      expect(second.logTail).toContain('MARKER');
      expect(second.logTail).toContain('live test');
      expect(invocations.length).toBeGreaterThanOrEqual(2);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should save the basic settings and environment variables',
    async () => {
      // Arrange
      const { functionName } = await createFunction('nodejs22.x');

      // Act
      const response = await sendJson(functionPath(functionName, '/configuration'), 'PATCH', {
        description: 'Live test',
        memorySize: 256,
        timeout: 10,
        environment: { GREETING: 'hello' },
      });

      // Assert
      const { function: updated } = await readJson<{ function: FunctionDetail }>(response);
      expect(updated).toMatchObject({
        description: 'Live test',
        memorySize: 256,
        timeout: 10,
        environment: { GREETING: 'hello' },
        lastUpdateStatus: 'Successful',
      });
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should publish a version and point an alias at it',
    async () => {
      // Arrange
      const { functionName } = await createFunction('nodejs22.x');

      // Act
      const published = await readJson<{ version: FunctionConfiguration }>(
        await sendJson(functionPath(functionName, '/versions'), 'POST', { description: 'v1' }),
        HTTP_CREATED,
      );
      const aliasResponse = await sendJson(functionPath(functionName, '/aliases'), 'POST', {
        name: 'live',
        functionVersion: published.version.version,
      });
      const versions = await readJson<{ versions: FunctionConfiguration[] }>(
        await app.request(functionPath(functionName, '/versions')),
      );
      const aliases = await readJson<{ aliases: FunctionAlias[] }>(
        await app.request(functionPath(functionName, '/aliases')),
      );
      const deleteResponse = await app.request(functionPath(functionName, '/aliases/live'), {
        method: 'DELETE',
      });

      // Assert
      expect(aliasResponse.status).toBe(HTTP_CREATED);
      expect(versions.versions.map((version) => version.version)).toEqual(['1']);
      expect(aliases.aliases.map((alias) => alias.functionVersion)).toEqual(['1']);
      expect(deleteResponse.status).toBe(HTTP_NO_CONTENT);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should refuse an SQS trigger until the execution role may read the queue',
    async () => {
      // Arrange
      const { functionName, role } = await createFunction('nodejs22.x');
      const queueName = uniqueName(`${NAME_PREFIX}-q`);
      createdQueues.push(queueName);
      await sendJson('/api/sqs/queues', 'POST', { name: queueName });
      const queueArn = `arn:aws:sqs:${config.region}:000000000000:${queueName}`;
      const mappingsPath = functionPath(functionName, '/event-source-mappings');

      // Act
      const refused = await sendJson(mappingsPath, 'POST', {
        eventSourceArn: queueArn,
        enabled: true,
      });
      await getIamClient().send(
        new PutRolePolicyCommand({
          RoleName: roleNameOf(role),
          PolicyName: 'sqs',
          PolicyDocument: JSON.stringify({
            Version: '2012-10-17',
            Statement: [
              {
                Effect: 'Allow',
                Action: ['sqs:ReceiveMessage', 'sqs:DeleteMessage', 'sqs:GetQueueAttributes'],
                Resource: queueArn,
              },
            ],
          }),
        }),
      );
      const created = await sendJson(mappingsPath, 'POST', {
        eventSourceArn: queueArn,
        enabled: false,
        batchSize: 5,
      });

      // Assert
      expect(refused.status).toBe(400);
      expect(await refused.text()).toContain('does not have permissions to call ReceiveMessage');
      const { eventSourceMapping } = await readJson<{ eventSourceMapping: EventSourceMapping }>(
        created,
        HTTP_CREATED,
      );
      expect(eventSourceMapping).toMatchObject({ eventSourceArn: queueArn, batchSize: 5 });
      const forQueue = await readJson<{ eventSourceMappings: EventSourceMapping[] }>(
        await app.request(
          `/api/lambda/event-source-mappings?eventSourceArn=${encodeURIComponent(queueArn)}`,
        ),
        200,
      );
      expect(forQueue.eventSourceMappings.map((mapping) => mapping.uuid)).toEqual([
        eventSourceMapping.uuid,
      ]);
      const deleteResponse = await app.request(
        `/api/lambda/event-source-mappings/${eventSourceMapping.uuid}`,
        { method: 'DELETE' },
      );
      expect(deleteResponse.status).toBe(HTTP_NO_CONTENT);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should add, refuse a taken ID, edit and delete a resource-based policy statement',
    async () => {
      // Arrange
      const { functionName } = await createFunction('nodejs22.x');
      const statementsPath = functionPath(functionName, '/policy/statements');
      const topicArn = `arn:aws:sns:${config.region}:000000000000:lc-lw-a-live-topic`;
      const statement = {
        statementId: 'lc-lw-a-sns',
        principal: 'sns.amazonaws.com',
        action: 'lambda:InvokeFunction',
        sourceArn: topicArn,
        sourceAccount: '000000000000',
      };

      // Act
      const added = await sendJson(statementsPath, 'POST', statement);
      const duplicate = await sendJson(statementsPath, 'POST', statement);
      const edited = await sendJson(`${statementsPath}/lc-lw-a-sns`, 'PUT', {
        principal: '000000000000',
        action: 'lambda:InvokeFunction',
      });
      const policy = await readJson<{ policy: FunctionPolicy }>(
        await app.request(functionPath(functionName, '/policy')),
      );
      const deleted = await app.request(`${statementsPath}/lc-lw-a-sns`, { method: 'DELETE' });

      // Assert
      const { statement: created } = await readJson<{ statement: PolicyStatement }>(
        added,
        HTTP_CREATED,
      );
      expect(created.editable).toEqual({
        principalType: 'service',
        principal: 'sns.amazonaws.com',
        action: 'lambda:InvokeFunction',
        sourceArn: topicArn,
        sourceAccount: '000000000000',
      });
      expect(duplicate.status).toBe(409);
      expect(await duplicate.text()).toContain('ResourceConflictException');
      await readJson<{ statement: PolicyStatement }>(edited);
      expect(policy.policy.statements).toHaveLength(1);
      expect(policy.policy.statements[0]?.editable).toMatchObject({
        principalType: 'account',
        principal: 'arn:aws:iam::000000000000:root',
        sourceArn: null,
      });
      expect(deleted.status).toBe(HTTP_NO_CONTENT);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should keep a statement when its edit is refused',
    async () => {
      // Arrange
      const { functionName } = await createFunction('nodejs22.x');
      const statementsPath = functionPath(functionName, '/policy/statements');
      await readJson(
        await sendJson(statementsPath, 'POST', {
          statementId: 'lc-lw-a-keep',
          principal: 'events.amazonaws.com',
          action: 'lambda:InvokeFunction',
        }),
        HTTP_CREATED,
      );

      // Act
      const refused = await sendJson(`${statementsPath}/lc-lw-a-keep`, 'PUT', {
        principal: '12345',
        action: 'lambda:InvokeFunction',
      });
      const policy = await readJson<{ policy: FunctionPolicy }>(
        await app.request(functionPath(functionName, '/policy')),
      );

      // Assert
      expect(refused.status).toBe(400);
      expect(policy.policy.statements.map((item) => [item.sid, item.principal])).toEqual([
        ['lc-lw-a-keep', 'events.amazonaws.com'],
      ]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should create a public function URL with CORS that answers a browser of an allowed site',
    async () => {
      // Arrange
      const { functionName } = await createFunction('nodejs22.x');
      const origin = 'https://example.com';

      // Act
      const response = await sendJson(functionPath(functionName, '/url'), 'PUT', {
        authType: 'NONE',
        cors: {
          allowOrigins: [origin],
          allowMethods: ['GET'],
          allowHeaders: [],
          exposeHeaders: [],
          maxAge: null,
          allowCredentials: false,
        },
      });
      const { functionUrl } = await readJson<{
        functionUrl: { functionUrl: string; cors: { allowOrigins: string[] } | null };
      }>(response);
      const fromAllowedSite = await getUrl(functionUrl.functionUrl, { origin });
      const fromOtherSite = await getUrl(functionUrl.functionUrl, {
        origin: 'https://other.example',
      });
      const { function: detail } = await readJson<{ function: FunctionDetail }>(
        await app.request(functionPath(functionName)),
      );
      const policy = await readJson<{ policy: { statements: { sid: string }[] } }>(
        await app.request(functionPath(functionName, '/policy')),
      );
      const deleteResponse = await app.request(functionPath(functionName, '/url'), {
        method: 'DELETE',
      });

      // Assert
      expect(detail.functionUrl).toBe(functionUrl.functionUrl);
      expect(functionUrl.cors?.allowOrigins).toEqual([origin]);
      // The starter code's answer proves that the URL ran the function
      expect(fromAllowedSite).toEqual({ status: 200, allowOrigin: origin, body: STARTER_BODY });
      expect(fromOtherSite).toEqual({ status: 200, allowOrigin: undefined, body: STARTER_BODY });
      expect(policy.policy.statements.map((statement) => statement.sid)).toEqual(
        expect.arrayContaining(['FunctionURLAllowPublicAccess', 'FunctionURLAllowInvokeAction']),
      );
      expect(deleteResponse.status).toBe(HTTP_NO_CONTENT);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should graph the invocations, durations and errors CloudWatch records for a function',
    async () => {
      // Arrange
      const { functionName } = await createFunction('nodejs22.x');
      await deploy(
        functionName,
        'index.mjs',
        "export const handler = async (event) => { if (event.fail) throw new Error('boom'); return 1; };\n",
      );

      // Act
      await invoke(functionName);
      await invoke(functionName, '{"fail":true}');
      const metrics = await waitForInvocationMetrics(functionName, 2);

      // Assert
      expect(metricTotal(metrics, 'invocations')).toBe(2);
      expect(metricTotal(metrics, 'errors')).toBe(1);
      expect(metrics.find((metric) => metric.id === 'durationMaximum')?.points).not.toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
