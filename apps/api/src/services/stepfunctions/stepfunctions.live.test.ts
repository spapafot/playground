import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type {
  EventPage,
  ExecutionDetailDto,
  ExecutionPage,
  StartedExecutionDto,
  SyncExecutionDto,
} from './executions-service.js';
import type { StateMachineDetailDto, ValidationDto } from './stepfunctions-service.js';
import type { AliasDto, VersionDto } from './versions-service.js';

const PREFIX = 'f3-sfn-live';
const LIVE_TEST_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 300;
const POLL_ATTEMPTS = 60;
const TOO_MANY_TOPICS = 200;
const NO_LOGGING = { level: 'OFF', includesExecutionData: false, logGroupName: null };
/** Indented by three blanks and with a line at the end, to see that the text stays as it is. */
const PASS_DEFINITION = `${JSON.stringify(
  { StartAt: 'Done', States: { Done: { Type: 'Pass', End: true } } },
  null,
  3,
)}\n`;

const app = liveApp();
const cleanUpSteps: Array<() => Promise<unknown>> = [];

function api(path: string): string {
  return `/api/stepfunctions${path}`;
}

function send(method: string, path: string, body?: unknown): Promise<Response> {
  return Promise.resolve(
    app.request(path, {
      method,
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

async function readJson<Body>(response: Response, status = 200): Promise<Body> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return JSON.parse(text) as Body;
}

async function expectNoContent(response: Response): Promise<void> {
  expect(response.status, await response.text()).toBe(204);
}

async function waitFor<Result>(
  read: () => Promise<Result>,
  isDone: (result: Result) => boolean,
): Promise<Result> {
  for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
    const result = await read();
    if (isDone(result)) return result;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Gave up after ${POLL_ATTEMPTS} attempts.`);
}

/** Makes an execution role as the create page does, with the permissions of the definition. */
async function createRole(name: string, usage: Record<string, unknown> = {}): Promise<string> {
  const { role } = await readJson<{ role: { arn: string } }>(
    await send('POST', api('/service-roles'), {
      roleName: name,
      stateMachineName: name,
      definition: PASS_DEFINITION,
      ...usage,
    }),
    201,
  );
  cleanUpSteps.push(() => send('DELETE', api(`/service-roles/${name}`)));
  return role.arn;
}

async function createStateMachine(
  name: string,
  roleArn: string,
  settings: Record<string, unknown> = {},
): Promise<string> {
  await readJson(
    await send('POST', api('/state-machines'), {
      name,
      type: 'STANDARD',
      definition: PASS_DEFINITION,
      roleArn,
      logging: NO_LOGGING,
      isTracingEnabled: false,
      kmsKeyId: null,
      ...settings,
    }),
    201,
  );
  const path = api(`/state-machines/${name}`);
  cleanUpSteps.push(() => send('DELETE', path));
  return path;
}

async function getStateMachine(path: string): Promise<StateMachineDetailDto> {
  return (await readJson<{ stateMachine: StateMachineDetailDto }>(await send('GET', path)))
    .stateMachine;
}

async function start(path: string, body: Record<string, unknown> = {}): Promise<string> {
  const { execution } = await readJson<{ execution: StartedExecutionDto }>(
    await send('POST', `${path}/executions`, { input: '{}', ...body }),
    201,
  );
  return `${path}/executions/${execution.name}`;
}

async function getExecution(path: string): Promise<ExecutionDetailDto> {
  return (await readJson<{ execution: ExecutionDetailDto }>(await send('GET', path))).execution;
}

function finished(path: string): Promise<ExecutionDetailDto> {
  return waitFor(
    () => getExecution(path),
    ({ status }) => status !== 'RUNNING',
  );
}

describeLive('Step Functions against the emulator', () => {
  afterAll(async () => {
    for (const step of cleanUpSteps.reverse()) await step();
  }, LIVE_TEST_TIMEOUT_MS);

  it(
    'should create, update, tag and delete a state machine without touching its definition',
    async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      const roleArn = await createRole(name);

      // Act
      const path = await createStateMachine(name, roleArn, { tags: { team: 'web', old: 'x' } });
      const created = await getStateMachine(path);
      await expectNoContent(
        await send('PATCH', path, {
          isTracingEnabled: true,
          loaded: { definition: created.definition },
        }),
      );
      await expectNoContent(
        await send('PUT', `${path}/tags`, {
          tags: { team: 'web', stage: 'dev' },
          loaded: created.tags,
        }),
      );
      const updated = await getStateMachine(path);

      // Assert
      expect(created).toMatchObject({
        name,
        type: 'STANDARD',
        status: 'ACTIVE',
        definition: PASS_DEFINITION,
        roleArn,
        logging: NO_LOGGING,
        isTracingEnabled: false,
        kmsKeyId: null,
      });
      expect(updated).toMatchObject({
        definition: PASS_DEFINITION,
        isTracingEnabled: true,
        tags: { team: 'web', stage: 'dev' },
      });

      // Act: a save from a state that is no longer the current one
      const stale = await send('PATCH', path, {
        definition: '{"StartAt":"A","States":{"A":{"Type":"Succeed"}}}',
        loaded: { definition: '{}' },
      });

      // Assert
      expect(stale.status).toBe(409);

      // Act and assert
      await expectNoContent(await send('DELETE', path));
      expect((await send('GET', path)).status).toBe(404);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it('should create nothing under a taken name, and keep no role that IAM refuses', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    const roleArn = await createRole(name);
    await createStateMachine(name, roleArn);
    const refusedRole = `${name}-refused`;
    // The permissions of so many topics are longer than an inline policy can be
    const states = Array.from({ length: TOO_MANY_TOPICS }, (_, index) => [
      `Send${index}`,
      {
        Type: 'Task',
        Resource: 'arn:aws:states:::sns:publish',
        Parameters: { TopicArn: `topic-with-a-rather-long-name-${index}`, Message: 'x' },
        End: true,
      },
    ]);
    const definition = JSON.stringify({ StartAt: 'Send0', States: Object.fromEntries(states) });
    const createWith = (settings: Record<string, unknown>) =>
      send('POST', api('/service-roles'), {
        roleName: refusedRole,
        stateMachineName: name,
        ...settings,
      });

    // Act
    const again = await send('POST', api('/state-machines'), {
      name,
      type: 'STANDARD',
      definition: PASS_DEFINITION,
      roleArn,
      logging: NO_LOGGING,
      isTracingEnabled: false,
      kmsKeyId: null,
      tags: { other: 'yes' },
    });
    const refused = await createWith({ definition });
    const secondTry = await createWith({ definition: PASS_DEFINITION });
    cleanUpSteps.push(() => send('DELETE', api(`/service-roles/${refusedRole}`)));

    // Assert
    expect(again.status).toBe(409);
    expect(refused.ok, await refused.text()).toBe(false);
    expect(secondTry.status, await secondTry.text()).toBe(201);
  });

  it('should read an object and a secret with the role that is limited to them', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    await readJson(await send('POST', '/api/s3/buckets', { name }), 201);
    cleanUpSteps.push(() => send('DELETE', `/api/s3/buckets/${name}`));
    await readJson(
      await send('POST', '/api/secretsmanager/secrets', { name, secretString: 'hidden' }),
      201,
    );
    cleanUpSteps.push(() => send('DELETE', `/api/secretsmanager/secrets/${name}`));
    const definition = JSON.stringify({
      StartAt: 'List',
      States: {
        List: {
          Type: 'Task',
          Resource: 'arn:aws:states:::aws-sdk:s3:listObjectsV2',
          Parameters: { Bucket: name },
          Next: 'Read',
        },
        Read: {
          Type: 'Task',
          Resource: 'arn:aws:states:::aws-sdk:secretsmanager:describeSecret',
          Parameters: { SecretId: name },
          End: true,
        },
      },
    });
    const path = await createStateMachine(name, await createRole(name, { definition }), {
      definition,
    });

    // Act
    const execution = await finished(await start(path));

    // Assert
    expect(execution.status, execution.cause ?? '').toBe('SUCCEEDED');
  });

  it('should find the state machines that call a function', async () => {
    // Arrange
    const name = uniqueName(PREFIX);
    const definition = JSON.stringify({
      StartAt: 'Call',
      States: {
        Call: {
          Type: 'Task',
          Resource: 'arn:aws:states:::lambda:invoke',
          Parameters: { FunctionName: `${name}:live` },
          End: true,
        },
      },
    });
    await createStateMachine(name, await createRole(name), { definition });
    const find = async (functionName: string) =>
      (
        await readJson<{ stateMachines: Array<{ name: string }> }>(
          await send('GET', api(`/state-machines?functionName=${functionName}`)),
        )
      ).stateMachines.map((stateMachine) => stateMachine.name);

    // Act and assert
    expect(await find(name)).toEqual([name]);
    expect(await find(`${name}-other`)).toEqual([]);
  });

  it('should answer the findings of Step Functions for a definition', async () => {
    // Act
    const check = async (definition: string) =>
      (
        await readJson<{ validation: ValidationDto }>(
          await send('POST', api('/definition-checks'), { definition, type: 'STANDARD' }),
        )
      ).validation;
    const [valid, missingTarget, broken] = await Promise.all([
      check(PASS_DEFINITION),
      check('{"StartAt":"A","States":{"A":{"Type":"Pass","Next":"B"}}}'),
      check('{\n  "StartAt" "A"\n}'),
    ]);

    // Assert
    expect(valid).toEqual({ isValid: true, diagnostics: [], isTruncated: false });
    expect(missingTarget?.diagnostics[0]).toMatchObject({ location: '/States/A/Next' });
    expect(broken?.diagnostics[0]).toMatchObject({ line: 2, location: null });
    expect(broken?.diagnostics[0]?.message).not.toContain('Source');
  });

  it(
    'should run a task with the permissions of the role that was made for the definition',
    async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      const queue = await readJson<{ url: string }>(
        await send('POST', '/api/sqs/queues', { name }),
        201,
      );
      cleanUpSteps.push(() => send('DELETE', `/api/sqs/queues/${name}`));
      const definition = JSON.stringify({
        StartAt: 'Send',
        States: {
          Send: {
            Type: 'Task',
            Resource: 'arn:aws:states:::sqs:sendMessage',
            Parameters: { QueueUrl: queue.url, MessageBody: 'hello' },
            End: true,
          },
        },
      });
      const path = await createStateMachine(name, await createRole(name, { definition }), {
        definition,
      });
      const powerless = `${name}-none`;
      const otherPath = await createStateMachine(powerless, await createRole(powerless), {
        definition,
      });

      // Act
      const [allowed, denied] = await Promise.all([
        finished(await start(path)),
        finished(await start(otherPath)),
      ]);

      // Assert
      expect(allowed.status, allowed.cause ?? '').toBe('SUCCEEDED');
      expect(denied.status).toBe('FAILED');
      expect(denied.cause).toContain('is not authorized to perform');
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should start, stop and redrive an execution and answer its events',
    async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      const path = await createStateMachine(name, await createRole(name), {
        definition: JSON.stringify({
          StartAt: 'Pause',
          States: { Pause: { Type: 'Wait', Seconds: 5, End: true } },
        }),
      });
      const execution = await start(path, { name: 'first', input: '{"a":1}' });

      // Act
      await expectNoContent(
        await send('POST', `${execution}/stop`, { error: 'Mine', cause: 'Enough' }),
      );
      const stopped = await getExecution(execution);
      await expectNoContent(await send('POST', `${execution}/redrive`));
      const redriven = await getExecution(execution);
      await expectNoContent(await send('POST', `${execution}/stop`, {}));
      const { events } = await readJson<EventPage>(await send('GET', `${execution}/events`));
      const { executions } = await readJson<ExecutionPage>(
        await send('GET', `${path}/executions?status=ABORTED`),
      );
      const { counts } = await readJson<{ counts: Record<string, Record<string, number>> }>(
        await send('GET', api('/execution-counts')),
      );

      // Assert
      expect(stopped).toMatchObject({
        status: 'ABORTED',
        error: 'Mine',
        cause: 'Enough',
        input: '{"a":1}',
        redriveStatus: 'REDRIVABLE',
      });
      expect(redriven).toMatchObject({ status: 'RUNNING', redriveCount: 1 });
      expect(events.map(({ type }) => type)).toEqual([
        'ExecutionStarted',
        'WaitStateEntered',
        'ExecutionAborted',
        'ExecutionRedriven',
        'WaitStateEntered',
        'ExecutionAborted',
      ]);
      expect(events[1]?.details).toMatchObject({ name: 'Pause', input: '{"a":1}' });
      expect(executions.map((item) => item.name)).toEqual(['first']);
      expect(counts[name]).toMatchObject({ ABORTED: 1, RUNNING: 0 });

      // Act and assert: the name is taken, and an execution that has ended is not stopped
      const again = await send('POST', `${path}/executions`, { name: 'first', input: '{"a":2}' });
      expect(again.status).toBe(409);
      expect((await send('POST', `${execution}/stop`, {})).status).toBe(409);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should publish versions and route an alias to them',
    async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      const path = await createStateMachine(name, await createRole(name), {
        publishesVersion: true,
      });
      const newDefinition = PASS_DEFINITION.replaceAll('Done', 'Finished');
      await expectNoContent(await send('PATCH', path, { definition: newDefinition }));

      // Act
      await readJson(await send('POST', `${path}/versions`, { description: 'Second' }), 201);
      await readJson(
        await send('POST', `${path}/aliases`, {
          name: 'live',
          routes: [{ version: '1', weight: 100 }],
        }),
        201,
      );
      await expectNoContent(
        await send('PATCH', `${path}/aliases/live`, {
          description: 'Moves over',
          routes: [
            { version: '1', weight: 0 },
            { version: '2', weight: 100 },
          ],
          loadedRoutes: [{ version: '1', weight: 100 }],
        }),
      );
      const execution = await finished(await start(path, { qualifier: 'live' }));
      const { versions } = await readJson<{ versions: VersionDto[] }>(
        await send('GET', `${path}/versions`),
      );
      const { aliases } = await readJson<{ aliases: AliasDto[] }>(
        await send('GET', `${path}/aliases`),
      );
      const { version } = await readJson<{ version: { definition: string } }>(
        await send('GET', `${path}/versions/1`),
      );

      // Assert
      expect(execution).toMatchObject({ status: 'SUCCEEDED', version: '2', alias: 'live' });
      expect(versions.map((item) => [item.version, item.description])).toEqual([
        ['2', 'Second'],
        ['1', ''],
      ]);
      expect(versions[0]?.lastExecutedAt).toBe(execution.startedAt);
      expect(aliases[0]).toMatchObject({ name: 'live', description: 'Moves over' });
      expect(version.definition).toBe(PASS_DEFINITION);

      // Act and assert: a version that an alias uses stays
      expect((await send('DELETE', `${path}/versions/2`)).status).toBe(409);
      await expectNoContent(await send('DELETE', `${path}/aliases/live`));
      await expectNoContent(await send('DELETE', `${path}/versions/2`));
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should run an Express state machine that writes to a new log group',
    async () => {
      // Arrange
      const name = uniqueName(PREFIX);
      const logGroupName = `/aws/vendedlogs/states/${name}-Logs`;
      cleanUpSteps.push(() =>
        send('DELETE', `/api/cloudwatch/log-groups/${encodeURIComponent(logGroupName)}`),
      );
      const path = await createStateMachine(
        name,
        await createRole(name, { features: ['logging'] }),
        {
          type: 'EXPRESS',
          logging: { level: 'ALL', includesExecutionData: true, logGroupName },
        },
      );

      // Act
      const { execution } = await readJson<{ execution: SyncExecutionDto }>(
        await send('POST', `${path}/sync-executions`, { input: '{"a":1}' }),
        201,
      );
      const { logGroups } = await readJson<{ logGroups: string[] }>(
        await send('GET', api('/log-groups')),
      );
      const window = `startTime=${Date.now() - 600_000}&endTime=${Date.now() + 60_000}&period=60`;
      const metrics = await waitFor(
        async () =>
          (
            await readJson<{ metrics: Array<{ id: string; points: unknown[] }> }>(
              await send('GET', `${path}/metrics?${window}`),
            )
          ).metrics,
        (series) => series.some(({ id, points }) => id === 'succeeded' && points.length > 0),
      );

      // Assert
      expect(execution).toMatchObject({ status: 'SUCCEEDED', output: '{"a":1}' });
      expect(execution.billedMemoryMb).toBeGreaterThan(0);
      expect(logGroups).toContain(logGroupName);
      expect(metrics.find(({ id }) => id === 'billedDuration')?.points).not.toHaveLength(0);
      expect((await send('GET', `${path}/executions`)).status).toBe(400);
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
