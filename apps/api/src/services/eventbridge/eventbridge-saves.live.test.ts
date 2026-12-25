import {
  CloudWatchLogsClient,
  DescribeDeliverySourcesCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  CreateEventBusCommand,
  DescribeApiDestinationCommand,
  DescribeArchiveCommand,
  DescribeEventBusCommand,
  DescribeRuleCommand,
  EventBridgeClient,
  ListTagsForResourceCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  type Target,
  UpdateApiDestinationCommand,
  UpdateArchiveCommand,
  UpdateConnectionCommand,
  UpdateEventBusCommand,
} from '@aws-sdk/client-eventbridge';
import {
  CreatePipeCommand,
  DescribePipeCommand,
  PipesClient,
  UpdatePipeCommand,
} from '@aws-sdk/client-pipes';
import {
  CreateScheduleCommand,
  GetScheduleCommand,
  SchedulerClient,
  UpdateScheduleCommand,
} from '@aws-sdk/client-scheduler';
import { DescribeSchemaCommand, SchemasClient, UpdateSchemaCommand } from '@aws-sdk/client-schemas';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { EventBusDetail } from './buses/bus-service.js';
import { createEventBridgeLiveHelpers } from './eventbridge-live-helpers.js';
import type { ConnectionDetail } from './integration/connection-service.js';
import type { RuleDetail } from './rules/rule-service.js';
import type { ScheduleDetail } from './scheduler/schedule-service.js';
import type { SchemaDetail } from './schema-registry/schema-registry-service.js';

const HTTP_CONFLICT = 409;
const POLL_INTERVAL_MS = 250;
const POLL_ATTEMPTS = 40;

/**
 * Resources with settings that Playground has no field for, made with the SDK. A save through the
 * routes changes one setting, and everything else has to stay, also what changed meanwhile.
 */
describeLive('EventBridge saves against the live emulator', () => {
  const live = createEventBridgeLiveHelpers(liveApp());
  const prefix = uniqueName('lc-evt-saves');
  const queueName = `${prefix}-queue`;
  const config = loadConfig();
  const clients = new ClientFactory(config, new EmulatorConnection(config));
  const eventbridge = clients.provider('eventbridge-saves', (base) => new EventBridgeClient(base));
  const pipes = clients.provider('pipes-saves', (base) => new PipesClient(base));
  const scheduler = clients.provider('scheduler-saves', (base) => new SchedulerClient(base));
  const logs = clients.provider('logs-saves', (base) => new CloudWatchLogsClient(base));
  const schemas = clients.provider('schemas-saves', (base) => new SchemasClient(base));
  let queueArn = '';
  let roleArn = '';

  beforeAll(async () => {
    queueArn = await live.createQueue(queueName);
    roleArn = await live.createRole(prefix, 'events', { targetArns: [queueArn] });
  });

  afterAll(async () => {
    await live.deleteQueue(queueName);
    await live.deleteRole(prefix);
  });

  it('should keep the settings, targets and tags of a rule that the user left alone', async () => {
    // Arrange
    const rulePath = `/api/eventbridge/buses/default/rules/${prefix}`;
    const settings = {
      Name: prefix,
      Description: 'Before',
      EventPattern: JSON.stringify({ source: [prefix] }),
      ScheduleExpression: 'rate(1 day)',
      State: 'ENABLED_WITH_ALL_CLOUDTRAIL_MANAGEMENT_EVENTS' as const,
      RoleArn: roleArn,
    };
    const opened: Target = {
      Id: 'opened',
      Arn: queueArn,
      RoleArn: roleArn,
      Input: '{"a":1}',
      RetryPolicy: { MaximumRetryAttempts: 3, MaximumEventAgeInSeconds: 120 },
    };
    const elsewhere: Target = { Id: 'elsewhere', Arn: queueArn, RoleArn: roleArn };
    const { RuleArn } = await eventbridge().send(
      new PutRuleCommand({ ...settings, Tags: [{ Key: 'team', Value: 'orders' }] }),
    );
    try {
      await eventbridge().send(new PutTargetsCommand({ Rule: prefix, Targets: [opened] }));
      const { rule } = await live.sendJson<{ rule: RuleDetail }>('GET', rulePath);
      const loaded = {
        description: rule.description ?? undefined,
        state: rule.state,
        // The form has room for one of the pattern and the schedule
        scheduleExpression: rule.scheduleExpression ?? undefined,
        targets: rule.targets.map(({ id, arn, roleArn: targetRole }) => ({
          id,
          arn,
          roleArn: targetRole ?? undefined,
          input: { type: 'constant', text: '{"a":1}' },
          maximumRetryAttempts: 3,
          maximumEventAgeInSeconds: 120,
        })),
        tags: rule.tags,
      };
      // Somebody else changes the rule while the form is open
      await eventbridge().send(new PutRuleCommand({ ...settings, Description: 'Elsewhere' }));
      await eventbridge().send(new PutTargetsCommand({ Rule: prefix, Targets: [elsewhere] }));
      await live.send('PUT', `${rulePath}/tags`, { tags: { ...rule.tags, elsewhere: 'yes' } });

      // Act
      await live.sendJson('PUT', rulePath, {
        ...loaded,
        targets: loaded.targets.map((target) => ({ ...target, maximumRetryAttempts: 5 })),
        tags: { team: 'stock' },
        loaded,
      });

      // Assert
      expect(await eventbridge().send(new DescribeRuleCommand({ Name: prefix }))).toMatchObject({
        ...settings,
        Description: 'Elsewhere',
      });
      const { Targets = [] } = await eventbridge().send(
        new ListTargetsByRuleCommand({ Rule: prefix }),
      );
      expect(Targets).toHaveLength(2);
      expect(Targets).toContainEqual(elsewhere);
      expect(Targets).toContainEqual({
        ...opened,
        RetryPolicy: { ...opened.RetryPolicy, MaximumRetryAttempts: 5 },
      });
      const { Tags = [] } = await eventbridge().send(
        new ListTagsForResourceCommand({ ResourceARN: RuleArn }),
      );
      expect(Object.fromEntries(Tags.map(({ Key, Value }) => [Key, Value]))).toEqual({
        team: 'stock',
        elsewhere: 'yes',
      });
    } finally {
      await live.send('DELETE', rulePath);
    }
  });

  it('should refuse a pattern that changed elsewhere, and save it over the new one', async () => {
    // Arrange: a rule without targets, which the form would not take as a new one
    const name = `${prefix}-pattern`;
    const rulePath = `/api/eventbridge/buses/default/rules/${name}`;
    const pattern = (source: string) => JSON.stringify({ source: [`${prefix}.${source}`] });
    const save = (openedPattern: string) => {
      const loaded = { state: 'ENABLED', eventPattern: openedPattern, targets: [] };
      return live.send('PUT', rulePath, { ...loaded, eventPattern: pattern('mine'), loaded });
    };
    await eventbridge().send(new PutRuleCommand({ Name: name, EventPattern: pattern('before') }));
    try {
      await eventbridge().send(
        new PutRuleCommand({ Name: name, EventPattern: pattern('elsewhere') }),
      );

      // Act
      const refused = await save(pattern('before'));
      const { EventPattern: kept } = await eventbridge().send(
        new DescribeRuleCommand({ Name: name }),
      );
      const saved = await save(pattern('elsewhere'));

      // Assert
      expect(refused.status).toBe(HTTP_CONFLICT);
      expect(kept).toBe(pattern('elsewhere'));
      expect(saved.status).toBe(200);
      expect(await eventbridge().send(new DescribeRuleCommand({ Name: name }))).toMatchObject({
        EventPattern: pattern('mine'),
      });
    } finally {
      await live.send('DELETE', rulePath);
    }
  });

  it('should keep the settings of a bus that changed meanwhile, and its other log delivery', async () => {
    // Arrange: the bus logs to a bucket, which Playground has no field for
    const busPath = `/api/eventbridge/buses/${prefix}`;
    const LogConfig = { Level: 'ERROR' as const, IncludeDetail: 'NONE' as const };
    await eventbridge().send(
      new CreateEventBusCommand({ Name: prefix, Description: 'Before', LogConfig }),
    );
    const readBus = () => eventbridge().send(new DescribeEventBusCommand({ Name: prefix }));
    try {
      const { eventBus } = await live.sendJson<{ eventBus: EventBusDetail }>('GET', busPath);
      const loaded = { description: 'Before', logging: { level: 'ERROR', includesDetail: false } };
      await eventbridge().send(
        new UpdateEventBusCommand({ Name: prefix, DeadLetterConfig: { Arn: queueArn } }),
      );

      // Act
      await live.sendJson('PUT', busPath, {
        ...loaded,
        logging: { level: 'INFO', includesDetail: false },
        loaded,
      });

      // Assert
      expect(eventBus.logging).toEqual({ ...loaded.logging, logGroupName: null });
      expect(await readBus()).toMatchObject({
        Description: 'Before',
        DeadLetterConfig: { Arn: queueArn },
        LogConfig: { ...LogConfig, Level: 'INFO' },
      });
      const { deliverySources = [] } = await logs().send(new DescribeDeliverySourcesCommand({}));
      expect(
        deliverySources.filter(({ resourceArns }) => resourceArns?.includes(eventBus.arn)),
      ).toEqual([]);
    } finally {
      await live.send('DELETE', busPath);
    }
  });

  it('should refuse a bus policy that was built from an old one', async () => {
    // Arrange
    const busName = `${prefix}-policy`;
    const policyPath = `/api/eventbridge/buses/${busName}/policy`;
    const { EventBusArn = '' } = await eventbridge().send(
      new CreateEventBusCommand({ Name: busName }),
    );
    const policy = (sid: string) =>
      JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Sid: sid,
            Effect: 'Allow',
            Principal: { AWS: `arn:aws:iam::${EventBusArn.split(':')[4]}:root` },
            Action: 'events:PutEvents',
            Resource: EventBusArn,
          },
        ],
      });
    const readPolicy = async () =>
      (await eventbridge().send(new DescribeEventBusCommand({ Name: busName }))).Policy ?? '';
    try {
      await live.sendJson('PUT', policyPath, { policy: policy('elsewhere'), loaded: null }, 204);

      // Act
      const replaced = await live.send('PUT', policyPath, {
        policy: policy('mine'),
        loaded: policy('before'),
      });
      const removed = await live.send('DELETE', policyPath, { loaded: null });
      const afterRefusal = await readPolicy();
      const loaded = policy('elsewhere');
      await live.sendJson('PUT', policyPath, { policy: policy('mine'), loaded }, 204);

      // Assert
      expect([replaced.status, removed.status]).toEqual([HTTP_CONFLICT, HTTP_CONFLICT]);
      expect(JSON.parse(afterRefusal)).toEqual(JSON.parse(policy('elsewhere')));
      expect(JSON.parse(await readPolicy())).toEqual(JSON.parse(policy('mine')));
    } finally {
      await live.send('DELETE', `/api/eventbridge/buses/${busName}`);
    }
  });

  it('should keep the logs in a bucket and the changes made elsewhere of a pipe', async () => {
    // Arrange
    const pipePath = `/api/eventbridge/pipes/${prefix}`;
    const S3LogDestination = {
      BucketName: prefix,
      BucketOwner: queueArn.split(':')[4] ?? '',
      Prefix: 'pipes/',
      OutputFormat: 'json' as const,
    };
    const filter = JSON.stringify({ body: { id: [1] } });
    const pipeRoleArn = await live.createRole(`${prefix}-pipe`, 'pipes', {
      sourceArns: [queueArn],
      targetArns: [queueArn],
    });
    const { Arn: targetArn = '' } = await eventbridge().send(
      new DescribeEventBusCommand({ Name: 'default' }),
    );
    const readPipe = () => pipes().send(new DescribePipeCommand({ Name: prefix }));
    const waitForPipe = async () => {
      for (let attempt = 0; attempt < POLL_ATTEMPTS; attempt += 1) {
        if ((await readPipe()).CurrentState === 'STOPPED') return;
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }
    };
    await pipes().send(
      new CreatePipeCommand({
        Name: prefix,
        Description: 'Before',
        DesiredState: 'STOPPED',
        Source: queueArn,
        SourceParameters: {
          FilterCriteria: { Filters: [{ Pattern: filter }] },
          SqsQueueParameters: { BatchSize: 5, MaximumBatchingWindowInSeconds: 3 },
        },
        Target: targetArn,
        TargetParameters: {
          EventBridgeEventBusParameters: { Source: 'before', DetailType: 'Test', Time: '$.time' },
        },
        RoleArn: pipeRoleArn,
        LogConfiguration: { Level: 'ERROR', S3LogDestination },
      }),
    );
    try {
      await waitForPipe();
      const loaded = {
        description: 'Before',
        source: { batchSize: 5, batchingWindowInSeconds: 3 },
        filters: [filter],
        target: {
          arn: targetArn,
          waitsForResponse: false,
          event: { source: 'before', detailType: 'Test' },
        },
        roleArn: pipeRoleArn,
        logging: { level: 'ERROR', includesExecutionData: false },
      };
      await pipes().send(
        new UpdatePipeCommand({
          Name: prefix,
          RoleArn: pipeRoleArn,
          Description: 'Elsewhere',
          SourceParameters: {
            SqsQueueParameters: { BatchSize: 5, MaximumBatchingWindowInSeconds: 9 },
          },
        }),
      );
      await waitForPipe();

      // Act
      await live.sendJson('PUT', pipePath, {
        ...loaded,
        target: { ...loaded.target, event: { source: 'mine', detailType: 'Test' } },
        logging: { level: 'INFO', includesExecutionData: true },
        loaded,
      });
      await waitForPipe();

      // Assert
      const { SourceParameters, ...pipe } = await readPipe();
      expect(SourceParameters).toEqual({
        FilterCriteria: { Filters: [{ Pattern: filter }] },
        SqsQueueParameters: { BatchSize: 5, MaximumBatchingWindowInSeconds: 9 },
      });
      expect(pipe.Description).toBe('Elsewhere');
      expect(pipe.TargetParameters).toEqual({
        EventBridgeEventBusParameters: { Source: 'mine', DetailType: 'Test', Time: '$.time' },
      });
      expect(pipe.LogConfiguration).toEqual({
        Level: 'INFO',
        IncludeExecutionData: ['ALL'],
        S3LogDestination,
      });
    } finally {
      await live.send('DELETE', pipePath);
      await live.deleteRole(`${prefix}-pipe`);
    }
  });

  it('should keep the task settings of a schedule, and what changed elsewhere', async () => {
    // Arrange: a task with a platform version and a tag, which the form has no field for
    const schedulePath = `/api/eventbridge/schedules/default/${prefix}`;
    const scheduleRoleArn = await live.createRole(`${prefix}-schedule`, 'scheduler', {
      targetArns: [queueArn],
    });
    const EcsParameters = {
      TaskDefinitionArn: queueArn.replace(':sqs:', ':ecs:').replace(/[^:]*$/, 'task-definition/a'),
      TaskCount: 1,
      LaunchType: 'FARGATE' as const,
      PlatformVersion: '1.4.0',
      Group: 'orders',
      EnableExecuteCommand: true,
    };
    const settings = {
      Name: prefix,
      GroupName: 'default',
      Description: 'Before',
      ScheduleExpression: 'rate(1 day)',
      ScheduleExpressionTimezone: 'UTC',
      FlexibleTimeWindow: { Mode: 'OFF' as const },
      State: 'ENABLED' as const,
      ActionAfterCompletion: 'NONE' as const,
      Target: {
        Arn: queueArn.replace(':sqs:', ':ecs:').replace(/[^:]*$/, 'cluster/a'),
        RoleArn: scheduleRoleArn,
        EcsParameters,
        RetryPolicy: { MaximumRetryAttempts: 3, MaximumEventAgeInSeconds: 120 },
      },
    };
    await scheduler().send(new CreateScheduleCommand(settings));
    try {
      const { schedule } = await live.sendJson<{ schedule: ScheduleDetail }>('GET', schedulePath);
      const { ecsTask, roleArn: targetRole, arn } = schedule.target;
      const loaded = {
        description: 'Before',
        scheduleExpression: schedule.scheduleExpression,
        timeZone: schedule.timeZone,
        flexibleWindowMinutes: null,
        state: 'ENABLED',
        actionAfterCompletion: 'NONE',
        target: {
          arn,
          roleArn: targetRole,
          ecsTask,
          maximumRetryAttempts: 3,
          maximumEventAgeInSeconds: 120,
        },
      };
      await scheduler().send(new UpdateScheduleCommand({ ...settings, State: 'DISABLED' }));

      // Act
      await live.sendJson('PUT', schedulePath, {
        ...loaded,
        timeZone: 'Europe/Athens',
        target: { ...loaded.target, ecsTask: { ...ecsTask, taskCount: 2 } },
        loaded,
      });

      // Assert
      const stored = await scheduler().send(
        new GetScheduleCommand({ GroupName: 'default', Name: prefix }),
      );
      expect(stored).toMatchObject({
        ...settings,
        State: 'DISABLED',
        ScheduleExpressionTimezone: 'Europe/Athens',
        Target: { ...settings.Target, EcsParameters: { ...EcsParameters, TaskCount: 2 } },
      });
    } finally {
      await live.send('DELETE', schedulePath);
      await live.deleteRole(`${prefix}-schedule`);
    }
  });

  it('should keep the retention of an archive that changed meanwhile', async () => {
    // Arrange
    const archivePath = `/api/eventbridge/archives/${prefix}`;
    const loaded = {
      description: 'Before',
      eventPattern: JSON.stringify({ source: [prefix] }),
      retentionDays: 1,
    };
    const archive = { ...loaded, name: prefix, eventBusName: 'default' };
    await live.sendJson('POST', '/api/eventbridge/archives', archive, 201);
    try {
      await eventbridge().send(
        new UpdateArchiveCommand({ ArchiveName: prefix, RetentionDays: 30 }),
      );

      // Act
      await live.sendJson('PUT', archivePath, { ...loaded, description: 'After', loaded });

      // Assert
      expect(
        await eventbridge().send(new DescribeArchiveCommand({ ArchiveName: prefix })),
      ).toMatchObject({
        Description: 'After',
        EventPattern: loaded.eventPattern,
        RetentionDays: 30,
      });
    } finally {
      await live.send('DELETE', archivePath);
    }
  });

  it('should keep what changed elsewhere in a connection and its API destination', async () => {
    // Arrange
    const connectionPath = `/api/eventbridge/connections/${prefix}`;
    const destinationPath = `/api/eventbridge/api-destinations/${prefix}`;
    const noParameters = { headers: [], queryStrings: [], bodies: [] };
    const authorization = {
      type: 'API_KEY',
      apiKeyName: 'x-api-key',
      apiKeyValue: 'value',
      invocationParameters: noParameters,
    };
    const { arn: connectionArn } = await live.sendJson<{ arn: string }>(
      'POST',
      '/api/eventbridge/connections',
      { name: prefix, description: 'Before', authorization },
      201,
    );
    const destination = {
      description: 'Before',
      connectionArn,
      endpoint: 'https://example.com/before',
      httpMethod: 'POST',
      rateLimitPerSecond: 10,
    };
    await live.sendJson(
      'POST',
      '/api/eventbridge/api-destinations',
      { ...destination, name: prefix },
      201,
    );
    const readConnection = async () =>
      (await live.sendJson<{ connection: ConnectionDetail }>('GET', connectionPath)).connection;
    const toLoaded = (connection: ConnectionDetail) => ({
      description: connection.description ?? undefined,
      authorization: {
        authorizationType: connection.authorizationType,
        apiKeyName: connection.apiKeyName,
        username: connection.username,
        oauth: connection.oauth,
        invocationParameters: connection.invocationParameters,
      },
    });
    try {
      const loaded = toLoaded(await readConnection());
      await eventbridge().send(
        new UpdateConnectionCommand({
          Name: prefix,
          Description: 'Elsewhere',
          AuthorizationType: 'API_KEY',
          AuthParameters: {
            ApiKeyAuthParameters: { ApiKeyName: 'x-api-key', ApiKeyValue: 'value' },
            InvocationHttpParameters: {
              HeaderParameters: [{ Key: 'x-team', Value: 'orders', IsValueSecret: false }],
            },
          },
        }),
      );
      await eventbridge().send(
        new UpdateApiDestinationCommand({ Name: prefix, InvocationRateLimitPerSecond: 50 }),
      );

      // Act
      const edited = {
        description: 'Before',
        authorization: { ...authorization, apiKeyName: 'b' },
      };
      const refused = await live.send('PUT', connectionPath, { ...edited, loaded });
      const afterRefusal = await readConnection();
      const reopened = toLoaded(afterRefusal);
      await live.sendJson('PUT', connectionPath, {
        authorization: { ...edited.authorization, invocationParameters: noParameters },
        description: reopened.description,
        loaded: reopened,
      });
      await live.sendJson('PUT', destinationPath, {
        ...destination,
        endpoint: 'https://example.com/after',
        loaded: destination,
      });

      // Assert
      expect(refused.status).toBe(HTTP_CONFLICT);
      expect(afterRefusal).toMatchObject({
        apiKeyName: 'x-api-key',
        invocationParameters: { headers: [{ key: 'x-team', value: 'orders', isSecret: false }] },
      });
      expect(await readConnection()).toMatchObject({ description: 'Elsewhere', apiKeyName: 'b' });
      expect(
        await eventbridge().send(new DescribeApiDestinationCommand({ Name: prefix })),
      ).toMatchObject({
        Description: 'Before',
        InvocationEndpoint: 'https://example.com/after',
        InvocationRateLimitPerSecond: 50,
      });
    } finally {
      await live.send('DELETE', destinationPath);
      await live.send('DELETE', connectionPath);
    }
  });

  it('should refuse a schema version that was not based on the newest one', async () => {
    // Arrange
    const registryPath = `/api/eventbridge/schema-registries/${prefix}`;
    const schemaPath = `${registryPath}/schemas/Order`;
    const content = (title: string) =>
      JSON.stringify({ openapi: '3.0.0', info: { version: '1.0.0', title }, paths: {} });
    const type = 'OpenApi3';
    const key = { RegistryName: prefix, SchemaName: 'Order' };
    await live.sendJson('POST', '/api/eventbridge/schema-registries', { name: prefix }, 201);
    try {
      await live.sendJson(
        'POST',
        `${registryPath}/schemas`,
        { name: 'Order', type, content: content('first'), description: 'Before' },
        201,
      );
      const { schema } = await live.sendJson<{ schema: SchemaDetail }>('GET', schemaPath);
      const loaded = { version: schema.version, description: 'Before' };
      await schemas().send(
        new UpdateSchemaCommand({
          ...key,
          Type: type,
          Content: content('elsewhere'),
          Description: 'Elsewhere',
        }),
      );

      // Act
      const edited = { type, content: content('mine'), description: 'Before' };
      const refused = await live.send('PUT', schemaPath, { ...edited, loaded });
      const afterRefusal = await schemas().send(new DescribeSchemaCommand(key));
      await live.sendJson('PUT', schemaPath, { ...edited, loaded: { ...loaded, version: '2' } });

      // Assert
      expect(refused.status).toBe(HTTP_CONFLICT);
      expect(afterRefusal).toMatchObject({ SchemaVersion: '2', Content: content('elsewhere') });
      // The description was left alone, so the new version keeps the one from elsewhere
      expect(await schemas().send(new DescribeSchemaCommand(key))).toMatchObject({
        SchemaVersion: '3',
        Content: content('mine'),
        Description: 'Elsewhere',
      });
    } finally {
      await live.send('DELETE', schemaPath);
      await live.send('DELETE', registryPath);
    }
  });
});
