import { setTimeout as delay } from 'node:timers/promises';
import { afterAll, describe, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { ChangeSetDto, CreatedChangeSetDto } from './change-sets-service.js';
import type { DriftDetectionDto, ResourceDriftDto } from './drift-service.js';
import type { StackExportDto } from './exports-service.js';
import type { StackDto, StackEventDto, StackSummaryDto } from './stack-mappers.js';
import type { StoredTemplateDto } from './template-source.js';
import type { TemplateDto, TemplateSummaryDto } from './templates-service.js';

const BASE = '/api/cloudformation';
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 240;
const TEST_TIMEOUT_MS = 90_000;
const PLAIN_SECRET = 'live-plain-secret';
const PLAIN_DEFAULT = 'live-plain-default';
const LONG_TEMPLATE_PADDING = 60_000;

const SAM_TEMPLATE = `Transform: AWS::Serverless-2016-10-31
Resources:
  Resize:
    Type: AWS::Serverless::Function
    Properties:
      Runtime: nodejs22.x
      Handler: index.handler
      InlineCode: exports.handler = async () => 'done';
`;

const app = liveApp();
const createdStacks = new Set<string>();

const settings = {
  parameters: [] as { key: string; value?: string }[],
  tags: {},
  capabilities: [] as string[],
  notificationArns: [] as string[],
  rollbackConfiguration: { monitoringTimeInMinutes: null, triggers: [] },
  disableRollback: false,
};

/** A new token for each request, as each form has its own. */
function newToken(): string {
  return uniqueName('f3-cfn-token');
}

function sendJson(method: string, path: string, body: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(`${BASE}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
}

async function read<Body>(path: string): Promise<Body> {
  const response = await app.request(`${BASE}${path}`);
  expect(response.status, path).toBe(200);
  return (await response.json()) as Body;
}

async function errorOf(response: Response): Promise<{ code: string; message: string }> {
  return ((await response.json()) as { error: { code: string; message: string } }).error;
}

function stackPath(stackId: string, suffix = ''): string {
  return `/stacks/${encodeURIComponent(stackId)}${suffix}`;
}

async function getStack(stackId: string): Promise<StackDto> {
  return (await read<{ stack: StackDto }>(stackPath(stackId))).stack;
}

async function waitUntil<Value>(
  readValue: () => Promise<Value>,
  isDone: (value: Value) => boolean,
): Promise<Value> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const value = await readValue();
    if (isDone(value)) return value;
    await delay(POLL_INTERVAL_MS);
  }
  throw new Error('The emulator did not finish in time');
}

function settle(stackId: string): Promise<StackDto> {
  return waitUntil(
    () => getStack(stackId),
    ({ status }) => !status.endsWith('_IN_PROGRESS') || status === 'REVIEW_IN_PROGRESS',
  );
}

async function createStack(
  name: string,
  body: string,
  options: Partial<typeof settings> & Record<string, unknown> = {},
): Promise<StackDto> {
  const response = await sendJson('POST', '/stacks', {
    ...settings,
    name,
    template: { kind: 'body', body },
    retainExceptOnCreate: false,
    terminationProtection: false,
    clientRequestToken: newToken(),
    ...options,
  });
  expect(response.status).toBe(201);
  const { stack } = (await response.json()) as { stack: { id: string } };
  createdStacks.add(stack.id);
  return settle(stack.id);
}

async function deleteStack(stackId: string, options: object = {}): Promise<StackDto> {
  const response = await sendJson('POST', stackPath(stackId, '/delete'), {
    clientRequestToken: newToken(),
    ...options,
  });
  expect(response.status).toBe(204);
  return settle(stackId);
}

function loadedState({ status, updatedTime }: StackDto) {
  return { status, updatedTime };
}

async function getChangeSet(stackId: string, changeSetId: string): Promise<ChangeSetDto> {
  const path = stackPath(stackId, `/change-sets/${encodeURIComponent(changeSetId)}`);
  return waitUntil(
    async () => (await read<{ changeSet: ChangeSetDto }>(path)).changeSet,
    ({ status }) => status === 'CREATE_COMPLETE' || status === 'FAILED',
  );
}

async function createChangeSet(stackId: string, input: object): Promise<ChangeSetDto> {
  const response = await sendJson('POST', stackPath(stackId, '/change-sets'), {
    ...settings,
    template: { kind: 'previous' },
    includeNestedStacks: false,
    clientRequestToken: newToken(),
    ...input,
  });
  expect(response.status).toBe(201);
  const { changeSet } = (await response.json()) as { changeSet: CreatedChangeSetDto };
  return getChangeSet(stackId, changeSet.id);
}

function queueTemplate(queueName: string, extra = ''): string {
  return `# Made by a test
Description: One queue
Parameters:
  Size:
    Type: Number
    Default: 30
  Password:
    Type: String
    NoEcho: true
    Default: ${PLAIN_DEFAULT}
Resources:
  Queue:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: ${queueName}
      VisibilityTimeout: !Ref Size
  Limit:
    Type: AWS::SSM::Parameter
    Properties:
      Name: ${queueName}
      Type: String
      Value: !Sub 'size \${Size}, password \${Password}'
${extra}`;
}

afterAll(async () => {
  for (const stackId of createdStacks) {
    const { status } = await getStack(stackId);
    if (status === 'DELETE_COMPLETE') continue;
    await sendJson('PUT', stackPath(stackId, '/termination-protection'), { enabled: false });
    await deleteStack(stackId);
  }
});

describeLive('CloudFormation against the emulator', () => {
  it(
    'should create, update and delete a stack, and keep the NoEcho value out of every answer',
    async () => {
      // Arrange
      const name = uniqueName('f3-cfn-live');
      const template = queueTemplate(name);

      // Act: create
      const created = await createStack(name, template, {
        parameters: [
          { key: 'Size', value: '35' },
          { key: 'Password', value: PLAIN_SECRET },
        ],
        tags: { team: 'web' },
      });

      // Assert
      expect(created).toMatchObject({
        name,
        status: 'CREATE_COMPLETE',
        description: 'One queue',
        tags: { team: 'web' },
        parameters: [
          { key: 'Password', value: '****' },
          { key: 'Size', value: '35' },
        ],
      });
      const { template: stored } = await read<{ template: TemplateDto }>(
        stackPath(created.id, '/template'),
      );
      expect(stored.body).toBe(template);

      // Act: a change set that changes the property that holds the password too
      const changeSet = await createChangeSet(created.id, {
        name: 'bigger',
        parameters: [{ key: 'Size', value: '40' }, { key: 'Password' }],
        tags: { team: 'web' },
      });

      // Assert
      expect(changeSet.status).toBe('CREATE_COMPLETE');
      expect(changeSet.changes).toHaveLength(2);
      expect(JSON.stringify(changeSet)).not.toContain(PLAIN_SECRET);
      expect(JSON.stringify(changeSet)).toContain('"beforeValue":"35"');

      // Act: a direct update makes the change set out of date
      const update = await sendJson('PUT', stackPath(created.id), {
        ...settings,
        template: { kind: 'previous' },
        parameters: [{ key: 'Size', value: '45' }, { key: 'Password' }],
        retainExceptOnCreate: false,
        clientRequestToken: newToken(),
        loaded: loadedState(created),
      });
      expect(update.status).toBe(200);
      const updated = await settle(created.id);

      // Assert
      expect(updated).toMatchObject({ status: 'UPDATE_COMPLETE', tags: {} });
      expect(updated.parameters).toContainEqual({ key: 'Size', value: '45', resolvedValue: null });
      const stale = await sendJson(
        'POST',
        stackPath(created.id, `/change-sets/${encodeURIComponent(changeSet.id)}/execute`),
        {
          retainExceptOnCreate: false,
          clientRequestToken: newToken(),
          loaded: loadedState(updated),
        },
      );
      expect(stale.status).toBe(409);
      expect((await errorOf(stale)).code).toBe('ChangedSinceOpened');

      const answers = await Promise.all(
        ['', '/events', '/resources', '/change-sets', '/resource-drifts'].map(async (suffix) =>
          (await app.request(`${BASE}${stackPath(created.id, suffix)}`)).text(),
        ),
      );
      expect(answers.join('\n')).not.toContain(PLAIN_SECRET);
      expect(answers.join('\n')).not.toContain(PLAIN_DEFAULT);

      // Act: delete
      const deleted = await deleteStack(created.id);

      // Assert: found by its ID, but not by its name
      expect(deleted.status).toBe('DELETE_COMPLETE');
      expect(deleted.deletedTime).not.toBeNull();
      const byName = await app.request(`${BASE}${stackPath(name)}`);
      expect(byName.status).toBe(404);
      const { stacks } = await read<{ stacks: StackSummaryDto[] }>('/stacks');
      expect(stacks.find(({ id }) => id === created.id)?.status).toBe('DELETE_COMPLETE');
    },
    TEST_TIMEOUT_MS,
  );

  it('should refuse an update from an older state of the stack', async () => {
    const name = uniqueName('f3-cfn-old');
    const stack = await createStack(name, queueTemplate(name));

    const response = await sendJson('PUT', stackPath(stack.id), {
      ...settings,
      template: { kind: 'previous' },
      retainExceptOnCreate: false,
      clientRequestToken: newToken(),
      loaded: { status: 'UPDATE_COMPLETE', updatedTime: '2026-12-01T10:00:00.000Z' },
    });

    expect(response.status).toBe(409);
    expect((await getStack(stack.id)).status).toBe('CREATE_COMPLETE');
  });

  it('should start one stack for two equal requests', async () => {
    const name = uniqueName('f3-cfn-twice');
    const token = { clientRequestToken: newToken() };

    const stacks = await Promise.all([
      createStack(name, queueTemplate(name), token),
      createStack(name, queueTemplate(name), token),
    ]);

    expect(stacks[0].id).toBe(stacks[1].id);
  });

  it(
    'should find the stacks with a function, also one that a SAM template makes',
    async () => {
      // Arrange
      const [withFunction, withoutFunction] = [
        uniqueName('f3-cfn-sam'),
        uniqueName('f3-cfn-plain'),
      ];
      const created = await Promise.all([
        createStack(withFunction, SAM_TEMPLATE, {
          capabilities: ['CAPABILITY_IAM', 'CAPABILITY_AUTO_EXPAND'],
        }),
        createStack(withoutFunction, queueTemplate(withoutFunction)),
      ]);
      expect(created.map(({ status }) => status)).toEqual(['CREATE_COMPLETE', 'CREATE_COMPLETE']);

      // Act
      const { stacks } = await read<{ stacks: StackSummaryDto[] }>(
        '/stacks?resourceType=AWS::Lambda::Function',
      );

      // Assert
      const names = stacks.map(({ name }) => name);
      expect(names).toContain(withFunction);
      expect(names).not.toContain(withoutFunction);
    },
    TEST_TIMEOUT_MS,
  );

  describe('templates', () => {
    it('should summarize a template without the default of its NoEcho parameter', async () => {
      const response = await sendJson('POST', '/template-summary', {
        template: { kind: 'body', body: queueTemplate('f3-cfn-summary') },
      });

      const text = await response.text();
      expect(response.status).toBe(200);
      expect(text).not.toContain(PLAIN_DEFAULT);
      const { summary } = JSON.parse(text) as { summary: TemplateSummaryDto };
      expect(summary.parameters).toMatchObject([
        { key: 'Size', noEcho: false, defaultValue: '30' },
        { key: 'Password', noEcho: true, hasDefault: true, defaultValue: null },
      ]);
    });

    it('should store a long template and create a stack from it', async () => {
      // Arrange
      const name = uniqueName('f3-cfn-long');
      const body = `# ${'x'.repeat(LONG_TEMPLATE_PADDING)}\n${queueTemplate(name)}`;
      const { buckets } = (await (await app.request('/api/s3/buckets')).json()) as {
        buckets: { name: string }[];
      };
      const hadBucket = buckets.some((bucket) =>
        bucket.name.startsWith('playground-cf-templates-'),
      );

      // Act
      const response = await sendJson('POST', '/templates', { fileName: 'my shop.yaml', body });
      const { template } = (await response.json()) as { template: StoredTemplateDto };
      const stack = await createStack(name, '', {
        template: { kind: 'url', url: template.url },
      });

      // Assert
      expect(response.status).toBe(201);
      expect(stack.status).toBe('CREATE_COMPLETE');
      await app.request(`/api/s3/buckets/${template.bucket}/objects`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ keys: [template.key] }),
      });
      // Only a bucket that this test made: the user's own one may hold templates
      if (!hadBucket) await app.request(`/api/s3/buckets/${template.bucket}`, { method: 'DELETE' });
    });
  });

  describe('failures', () => {
    it('should name the resource that stopped a create, which can only be deleted', async () => {
      // Arrange
      const name = uniqueName('f3-cfn-fail');
      const bucket = '  Bucket: {Type: AWS::S3::Bucket, Properties: {BucketName: NOT_VALID}}\n';

      // Act
      const stack = await createStack(name, queueTemplate(name, bucket));

      // Assert
      expect(stack).toMatchObject({ status: 'ROLLBACK_COMPLETE', deletedTime: null });
      const { events } = await read<{ events: StackEventDto[] }>(stackPath(stack.id, '/events'));
      const failure = events.find(({ status }) => status === 'CREATE_FAILED');
      expect(failure?.logicalId).toBe('Bucket');
      expect(failure?.statusReason).toContain('bucket is not valid');
    });

    it('should answer what the check of the template found', async () => {
      // Arrange
      const name = uniqueName('f3-cfn-check');
      const wrong = '  Wrong: {Type: AWS::SSM::Parameter, Properties: {Type: Nope, Value: x}}\n';

      // Act
      const stack = await createStack(name, queueTemplate(name, wrong));
      const response = await sendJson('POST', '/change-sets', {
        ...settings,
        stackName: `${name}-review`,
        name: 'first',
        template: { kind: 'body', body: queueTemplate(`${name}-review`, wrong) },
        includeNestedStacks: false,
        clientRequestToken: newToken(),
      });
      const { changeSet: created } = (await response.json()) as { changeSet: CreatedChangeSetDto };
      createdStacks.add(created.stackId);
      const changeSet = await getChangeSet(created.stackId, created.id);

      // Assert
      const reason = expect.stringContaining('must be one of [String, StringList]') as string;
      const { events } = await read<{ events: StackEventDto[] }>(stackPath(stack.id, '/events'));
      expect(events.flatMap(({ validation }) => validation ?? [])).toMatchObject([
        { logicalId: 'Wrong', resourceType: 'AWS::SSM::Parameter', reason },
      ]);
      expect(changeSet).toMatchObject({
        status: 'FAILED',
        isEmpty: false,
        validationFailures: [{ logicalId: 'Wrong', reason }],
      });
      expect((await getStack(created.stackId)).status).toBe('REVIEW_IN_PROGRESS');
    });

    it('should tell that a change set has no changes', async () => {
      const name = uniqueName('f3-cfn-empty');
      const stack = await createStack(name, queueTemplate(name));

      const changeSet = await createChangeSet(stack.id, {
        name: 'same',
        parameters: [{ key: 'Size' }, { key: 'Password' }],
      });

      expect(changeSet).toMatchObject({ status: 'FAILED', isEmpty: true, changes: [] });
    });

    it('should name termination protection as the reason of a refused delete', async () => {
      const name = uniqueName('f3-cfn-guard');
      const stack = await createStack(name, queueTemplate(name), { terminationProtection: true });

      const response = await sendJson('POST', stackPath(stack.id, '/delete'), {
        clientRequestToken: newToken(),
      });

      expect(response.status).toBe(400);
      expect((await errorOf(response)).message).toContain('TerminationProtection is enabled');
    });
  });

  it(
    'should execute a change set and name the stack that imports an export',
    async () => {
      // Arrange
      const name = uniqueName('f3-cfn-exp');
      const exportName = `${name}:queue/arn`;
      const exporting = (size: number) =>
        `Resources: {Queue: {Type: AWS::SQS::Queue, Properties: {QueueName: ${name}, VisibilityTimeout: ${size}}}}
Outputs: {Arn: {Value: !GetAtt Queue.Arn, Export: {Name: '${exportName}'}}}`;
      const importing = `Resources: {Limit: {Type: AWS::SSM::Parameter, Properties: {Name: ${name}, Type: String, Value: !ImportValue '${exportName}'}}}`;
      const stack = await createStack(name, exporting(30));
      const importer = await createStack(`${name}-user`, importing);

      // Act
      const changeSet = await createChangeSet(stack.id, {
        name: 'bigger',
        template: { kind: 'body', body: exporting(31) },
      });
      const response = await sendJson(
        'POST',
        stackPath(stack.id, `/change-sets/${encodeURIComponent(changeSet.id)}/execute`),
        {
          retainExceptOnCreate: false,
          clientRequestToken: newToken(),
          loaded: loadedState(stack),
        },
      );

      // Assert
      expect(response.status).toBe(204);
      expect((await settle(stack.id)).status).toBe('UPDATE_COMPLETE');
      const { exports } = await read<{ exports: StackExportDto[] }>('/exports');
      expect(exports.find((entry) => entry.name === exportName)?.stackId).toBe(stack.id);
      const path = `/exports/${encodeURIComponent(exportName)}/imports`;
      expect((await read<{ stackNames: string[] }>(path)).stackNames).toEqual([importer.name]);

      // Act: the export is in use, so the delete is taken back
      const refused = await deleteStack(stack.id);

      // Assert
      expect(refused.status).toBe('UPDATE_COMPLETE');
      expect(refused.statusReason).toContain(`in use by ${importer.name}`);

      // Without its importer, the export can go
      await deleteStack(importer.id);
      expect((await read<{ stackNames: string[] }>(path)).stackNames).toEqual([]);
      expect((await deleteStack(stack.id)).status).toBe('DELETE_COMPLETE');
    },
    TEST_TIMEOUT_MS,
  );

  it(
    'should find the drift of a resource and mask its secret property',
    async () => {
      // Arrange
      const name = uniqueName('f3-cfn-drift');
      const stack = await createStack(
        name,
        `Parameters:
  Retention: {Type: Number, NoEcho: true, Default: 120}
Resources:
  Queue:
    Type: AWS::SQS::Queue
    Properties:
      QueueName: ${name}
      VisibilityTimeout: 30
      MessageRetentionPeriod: !Ref Retention
`,
      );
      const change = await app.request(`/api/sqs/queues/${name}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attributes: { VisibilityTimeout: '77', MessageRetentionPeriod: '180' },
        }),
      });
      expect(change.ok).toBe(true);

      // Act
      const started = await app.request(`${BASE}${stackPath(stack.id, '/drift-detections')}`, {
        method: 'POST',
      });
      const { detection } = (await started.json()) as { detection: { id: string } };
      const finished = await waitUntil(
        async () =>
          (await read<{ detection: DriftDetectionDto }>(`/drift-detections/${detection.id}`))
            .detection,
        ({ status }) => status !== 'DETECTION_IN_PROGRESS',
      );

      // Assert
      expect(finished).toMatchObject({ stackDriftStatus: 'DRIFTED', driftedResourceCount: 1 });
      const { resourceDrifts } = await read<{ resourceDrifts: ResourceDriftDto[] }>(
        stackPath(stack.id, '/resource-drifts'),
      );
      expect(resourceDrifts).toMatchObject([{ logicalId: 'Queue', status: 'MODIFIED' }]);
      expect(resourceDrifts[0]?.differences).toHaveLength(2);
      expect(resourceDrifts[0]?.differences).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ path: '/VisibilityTimeout', expected: '30', actual: '77' }),
          expect.objectContaining({
            path: '/MessageRetentionPeriod',
            expected: '****',
            actual: '****',
          }),
        ]),
      );
    },
    TEST_TIMEOUT_MS,
  );
});
