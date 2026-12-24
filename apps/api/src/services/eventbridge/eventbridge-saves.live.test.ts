import {
  DescribeRuleCommand,
  EventBridgeClient,
  ListTagsForResourceCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  type Target,
} from '@aws-sdk/client-eventbridge';
import { DescribeSchemaCommand, SchemasClient, UpdateSchemaCommand } from '@aws-sdk/client-schemas';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import { createEventBridgeLiveHelpers } from './eventbridge-live-helpers.js';
import type { RuleDetail } from './rules/rule-service.js';
import type { SchemaDetail } from './schema-registry/schema-registry-service.js';

const HTTP_CONFLICT = 409;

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
