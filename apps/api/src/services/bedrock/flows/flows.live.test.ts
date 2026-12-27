import { afterAll, beforeAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { FlowAliasDto } from './flow-aliases-service.js';
import type { FlowRunDto } from './flow-run-service.js';
import type {
  FlowDto,
  FlowSummaryDto,
  FlowVersionDto,
  FlowVersionSummaryDto,
} from './flows-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const PREPARE_POLL_MS = 300;
const PREPARE_ATTEMPTS = 40;
const LAMBDA_TIMEOUT_MS = 60_000;

const input = (type = 'String') => ({
  name: 'FlowInput',
  type: 'Input',
  configuration: { input: {} },
  outputs: [{ name: 'document', type }],
});
const output = (type = 'String') => ({
  name: 'FlowOutput',
  type: 'Output',
  configuration: { output: {} },
  inputs: [{ name: 'document', type, expression: '$.data' }],
});
const data = (
  name: string,
  source: string,
  sourceOutput: string,
  target: string,
  targetInput: string,
) => ({
  name,
  type: 'Data',
  source,
  target,
  configuration: { data: { sourceOutput, targetInput } },
});

/** Shouts the input: FlowInput > an inline code node > FlowOutput. */
const shoutDefinition = (mark: string) => ({
  nodes: [
    input(),
    {
      name: 'Shout',
      type: 'InlineCode',
      configuration: { inlineCode: { code: `text + "${mark}"`, language: 'Python_3' } },
      inputs: [{ name: 'text', type: 'String', expression: '$.data' }],
      outputs: [{ name: 'response', type: 'String' }],
    },
    output(),
  ],
  connections: [
    data('InputToShout', 'FlowInput', 'document', 'Shout', 'text'),
    data('ShoutToOutput', 'Shout', 'response', 'FlowOutput', 'document'),
  ],
});

describeLive('Bedrock flows (live)', () => {
  const app = liveApp();
  const roleName = uniqueName('lc-br-flow-role');
  const createdFlowIds: string[] = [];
  let roleArn = '';

  async function sendTo<Body>(path: string, method = 'GET', body?: unknown) {
    const response = await app.request(path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await response.text();
    return { status: response.status, body: (text ? JSON.parse(text) : null) as Body };
  }

  const send = <Body>(path: string, method = 'GET', body?: unknown) =>
    sendTo<Body>(`/api/bedrock/flows${path}`, method, body);

  async function createFlow(fields: Record<string, unknown> = {}): Promise<FlowSummaryDto> {
    const { status, body } = await send<{ flow: FlowSummaryDto }>('', 'POST', {
      name: uniqueName('lc-br-flow'),
      roleArn,
      ...fields,
    });
    expect(status, JSON.stringify(body)).toBe(HTTP_CREATED);
    createdFlowIds.push(body.flow.id);
    return body.flow;
  }

  async function waitUntilPrepared(id: string): Promise<FlowDto> {
    for (let attempt = 0; attempt < PREPARE_ATTEMPTS; attempt += 1) {
      const { body } = await send<{ flow: FlowDto }>(`/${id}`);
      if (body.flow.status !== 'Preparing') return body.flow;
      await new Promise((resolve) => setTimeout(resolve, PREPARE_POLL_MS));
    }
    throw new Error(`Flow ${id} is still being prepared.`);
  }

  beforeAll(async () => {
    const { body } = await sendTo<{ role: { arn: string } }>('/api/bedrock/service-roles', 'POST', {
      roleName,
    });
    roleArn = body.role.arn;
  });

  afterAll(async () => {
    for (const id of createdFlowIds) await send(`/${id}`, 'DELETE');
    await sendTo(`/api/iam/roles/${roleName}`, 'DELETE');
  });

  it('should create, run, duplicate and delete a flow', async () => {
    // Arrange
    const { id } = await createFlow({ description: 'First', definition: shoutDefinition('!') });
    const prepared = await waitUntilPrepared(id);

    // Act
    const { body } = await send<{ run: FlowRunDto }>(`/${id}/run`, 'POST', { input: 'hi' });
    const copy = await send<{ flow: FlowSummaryDto }>(`/${id}/duplicate`, 'POST', {
      name: uniqueName('lc-br-flow-copy'),
    });
    createdFlowIds.push(copy.body.flow.id);
    const deleted = await send(`/${id}`, 'DELETE');

    // Assert
    expect(prepared).toMatchObject({ status: 'Prepared', description: 'First', validations: [] });
    expect(body.run.outputs).toEqual([{ nodeName: 'FlowOutput', content: 'hi!' }]);
    expect(body.run.steps.map(({ nodeName }) => nodeName)).toEqual([
      'FlowInput',
      'Shout',
      'FlowOutput',
    ]);
    expect((await waitUntilPrepared(copy.body.flow.id)).definition).toEqual(prepared.definition);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/${id}`)).status).toBe(HTTP_NOT_FOUND);
  });

  it('should store a broken definition and name the connection that is wrong', async () => {
    // Arrange
    const definition = shoutDefinition('!');
    definition.connections[0]!.target = 'Nobody';
    const { id } = await createFlow({ definition });

    // Act
    const flow = await waitUntilPrepared(id);
    const run = await send(`/${id}/run`, 'POST', { input: 'hi' });

    // Assert
    expect(flow.status).toBe('Failed');
    expect(flow.validations).toContainEqual(
      expect.objectContaining({ severity: 'Error', connection: 'InputToShout', node: null }),
    );
    expect(run.status).toBe(HTTP_BAD_REQUEST);
  });

  it('should keep the definition when only the description changes, and stay runnable', async () => {
    // Arrange
    const { id, name } = await createFlow({ definition: shoutDefinition('!') });
    const before = await waitUntilPrepared(id);

    // Act
    const { status } = await send(`/${id}`, 'PATCH', { description: 'New' });

    // Assert
    expect(status).toBe(200);
    expect(await waitUntilPrepared(id)).toMatchObject({
      name,
      description: 'New',
      status: 'Prepared',
      definition: before.definition,
    });
  });

  it('should refuse a definition that was changed elsewhere, and save it on the second try', async () => {
    // Arrange
    const { id } = await createFlow();
    await send(`/${id}`, 'PATCH', { definition: shoutDefinition('?') });
    const { definition: stored } = await waitUntilPrepared(id);

    // Act
    const refused = await send(`/${id}`, 'PATCH', {
      definition: shoutDefinition('!'),
      loaded: { definition: null },
    });
    const saved = await send(`/${id}`, 'PATCH', {
      definition: shoutDefinition('!'),
      loaded: { definition: stored },
    });

    // Assert
    expect([refused.status, saved.status]).toEqual([HTTP_CONFLICT, 200]);
    expect((await waitUntilPrepared(id)).definition).toEqual(shoutDefinition('!'));
  });

  it('should publish versions and point an alias to them', async () => {
    // Arrange
    const { id } = await createFlow({ definition: shoutDefinition('!') });
    await waitUntilPrepared(id);

    // Act
    const created = await send<{ alias: FlowAliasDto }>(`/${id}/aliases`, 'POST', {
      name: 'prod',
      description: 'Live',
    });
    const aliasPath = `/${id}/aliases/${created.body.alias.id}`;
    const taken = await send(`/${id}/aliases`, 'POST', { name: 'prod' });
    const moved = await send<{ alias: FlowAliasDto }>(aliasPath, 'PATCH', { version: null });
    const refused = await send(aliasPath, 'PATCH', { version: '1', loaded: { version: '9' } });
    const versions = await send<{ versions: FlowVersionSummaryDto[] }>(`/${id}/versions`);
    const snapshot = await send<{ flow: FlowVersionDto }>(`/${id}/versions/1`);
    const inUse = await send(`/${id}/versions/3`, 'DELETE');
    const deletedVersion = await send(`/${id}/versions/1`, 'DELETE');
    const deletedAlias = await send(aliasPath, 'DELETE');
    const aliases = await send<{ aliases: FlowAliasDto[] }>(`/${id}/aliases`);

    // Assert
    expect(created.body.alias).toMatchObject({ name: 'prod', description: 'Live', version: '1' });
    expect(moved.body.alias).toMatchObject({ name: 'prod', description: 'Live', version: '3' });
    // Version 2 was published for the refused alias and deleted again
    expect(versions.body.versions.map(({ version }) => version)).toEqual(['1', '3']);
    expect(snapshot.body.flow.definition).toEqual(shoutDefinition('!'));
    expect([taken.status, refused.status, inUse.status]).toEqual([
      HTTP_CONFLICT,
      HTTP_CONFLICT,
      HTTP_CONFLICT,
    ]);
    expect([deletedVersion.status, deletedAlias.status]).toEqual([
      HTTP_NO_CONTENT,
      HTTP_NO_CONTENT,
    ]);
    expect(aliases.body.aliases).toEqual([]);
  });

  it(
    'should run a Lambda function in a flow',
    async () => {
      // Arrange
      const functionName = uniqueName('lc-br-flow-fn');
      const created = await sendTo<{ function: { functionArn: string; role: string } }>(
        '/api/lambda/functions',
        'POST',
        {
          functionName,
          runtime: 'python3.13',
          architecture: 'x86_64',
          executionRole: { type: 'create' },
        },
      );
      expect(created.status, JSON.stringify(created.body)).toBe(HTTP_CREATED);
      try {
        const { id } = await createFlow({
          definition: {
            nodes: [
              input(),
              {
                name: 'Call',
                type: 'LambdaFunction',
                configuration: { lambdaFunction: { lambdaArn: created.body.function.functionArn } },
                inputs: [{ name: 'codeHookInput', type: 'String', expression: '$.data' }],
                outputs: [{ name: 'functionResponse', type: 'Object' }],
              },
              output('Object'),
            ],
            connections: [
              data('InputToCall', 'FlowInput', 'document', 'Call', 'codeHookInput'),
              data('CallToOutput', 'Call', 'functionResponse', 'FlowOutput', 'document'),
            ],
          },
        });
        await waitUntilPrepared(id);

        // Act
        const { status, body } = await send<{ run: FlowRunDto }>(`/${id}/run`, 'POST', {
          input: 'hi',
        });

        // Assert
        expect(status, JSON.stringify(body)).toBe(200);
        expect(body.run.outputs[0]?.content).toMatchObject({ statusCode: 200 });
      } finally {
        await sendTo(`/api/lambda/functions/${functionName}`, 'DELETE');
        const functionRole = created.body.function.role.split('/').pop() ?? '';
        await sendTo(`/api/iam/roles/${functionRole}`, 'DELETE');
      }
    },
    LAMBDA_TIMEOUT_MS,
  );

  it('should keep a tag that was added elsewhere', async () => {
    // Arrange
    const { id } = await createFlow({ tags: { team: 'lc' } });
    await send(`/${id}/tags`, 'PUT', { tags: { team: 'lc', added: 'yes' } });

    // Act
    const { status } = await send(`/${id}/tags`, 'PUT', {
      tags: { team: 'new' },
      loaded: { team: 'lc' },
    });

    // Assert
    expect(status).toBe(HTTP_NO_CONTENT);
    expect((await send(`/${id}/tags`)).body).toEqual({ tags: { team: 'new', added: 'yes' } });
  });
});
