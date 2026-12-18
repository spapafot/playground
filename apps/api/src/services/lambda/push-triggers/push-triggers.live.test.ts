import {
  CreateApiCommand,
  ApiGatewayV2Client,
  DeleteApiCommand,
  GetApisCommand,
} from '@aws-sdk/client-apigatewayv2';
import {
  CreateListenerCommand,
  CreateLoadBalancerCommand,
  DeleteLoadBalancerCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { DescribeSubnetsCommand, EC2Client } from '@aws-sdk/client-ec2';
import { APIGatewayClient, DeleteRestApiCommand } from '@aws-sdk/client-api-gateway';
import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
  DeleteLogGroupCommand,
  FilterLogEventsCommand,
  PutLogEventsCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  DeleteRuleCommand,
  EventBridgeClient,
  PutEventsCommand,
} from '@aws-sdk/client-eventbridge';
import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import {
  CreateTopicCommand,
  DeleteTopicCommand,
  PublishCommand,
  SNSClient,
} from '@aws-sdk/client-sns';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { DeleteTopicRuleCommand, IoTClient, ListTopicRulesCommand } from '@aws-sdk/client-iot';
import {
  IoTDataPlaneClient,
  PublishCommand as PublishMessageCommand,
} from '@aws-sdk/client-iot-data-plane';
import { describeLive } from '../../../test/live-emulator.js';
import { createLambdaLiveContext, LIVE_TEST_TIMEOUT_MS } from '../lambda-live-context.js';
import type { PushTrigger } from './push-triggers-service.js';

const ECHO_CODE = `export const handler = async (event) => {
  console.log('EVENT ' + JSON.stringify(event));
  return { statusCode: 200, body: 'ok' };
};
`;

describeLive('Lambda push triggers against the live emulator', () => {
  const live = createLambdaLiveContext();
  const logs = live.client('logs', (config) => new CloudWatchLogsClient(config));
  let functionName = '';
  const name = live.uniqueName();

  const triggersPath = () => `/lambda/functions/${functionName}/push-triggers`;

  async function listTriggers<Source extends PushTrigger['source']>(source: Source) {
    const { pushTriggers } = await live.expectOk<{ pushTriggers: PushTrigger[] }>(triggersPath());
    return pushTriggers.filter(
      (trigger): trigger is Extract<PushTrigger, { source: Source }> => trigger.source === source,
    );
  }

  async function removeTrigger(trigger: PushTrigger): Promise<void> {
    await live.expectOk(`${triggersPath()}/${encodeURIComponent(trigger.id)}`, 'DELETE');
  }

  /** The function logs each event it gets, so a marker in its log proves the delivery. */
  function waitForEvent(marker: string): Promise<true> {
    return live.waitFor(`the event ${marker}`, async () => {
      const { events = [] } = await logs
        .send(new FilterLogEventsCommand({ logGroupName: `/aws/lambda/${functionName}` }))
        .catch(() => ({ events: [] }));
      return events.some(({ message = '' }) => message.includes(marker)) || undefined;
    });
  }

  beforeAll(async () => {
    functionName = await live.createFunction({ code: ECHO_CODE });
  }, LIVE_TEST_TIMEOUT_MS);

  afterAll(() => live.cleanUp(), LIVE_TEST_TIMEOUT_MS);

  it(
    'should invoke the function for new objects of a bucket',
    async () => {
      // Arrange
      const s3 = live.client('s3', (config) => new S3Client({ ...config, forcePathStyle: true }));
      await s3.send(new CreateBucketCommand({ Bucket: name }));
      live.onCleanUp(async () => {
        await s3.send(new DeleteObjectCommand({ Bucket: name, Key: 'in/s3-marker' }));
        await s3.send(new DeleteBucketCommand({ Bucket: name }));
      });

      // Act
      await live.expectOk(triggersPath(), 'POST', {
        source: 's3',
        bucketArn: `arn:aws:s3:::${name}`,
        events: ['s3:ObjectCreated:*'],
        prefix: 'in/',
      });
      await s3.send(new PutObjectCommand({ Bucket: name, Key: 'in/s3-marker', Body: 'x' }));

      // Assert
      await waitForEvent('s3-marker');
      const [trigger] = await listTriggers('s3');
      expect(trigger).toMatchObject({ prefix: 'in/', events: ['s3:ObjectCreated:*'] });
      await removeTrigger(trigger!);
      expect(await listTriggers('s3')).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should invoke the function for the messages of a topic',
    async () => {
      // Arrange
      const sns = live.client('sns', (config) => new SNSClient(config));
      const { TopicArn: topicArn } = await sns.send(new CreateTopicCommand({ Name: name }));
      live.onCleanUp(() => sns.send(new DeleteTopicCommand({ TopicArn: topicArn })));

      // Act
      await live.expectOk(triggersPath(), 'POST', { source: 'sns', topicArn });
      await sns.send(new PublishCommand({ TopicArn: topicArn, Message: 'sns-marker' }));

      // Assert
      await waitForEvent('sns-marker');
      const [trigger] = await listTriggers('sns');
      await removeTrigger(trigger!);
      expect(await listTriggers('sns')).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should invoke the function for a rule and for a schedule',
    async () => {
      // Arrange
      const events = live.client('events', (config) => new EventBridgeClient(config));
      live.onCleanUp(() => events.send(new DeleteRuleCommand({ Name: name })));
      const inThreeSeconds = new Date(Date.now() + 3000).toISOString().slice(0, 19);

      // Act
      await live.expectOk(triggersPath(), 'POST', {
        source: 'eventbridge',
        rule: { newRule: { name, eventPattern: JSON.stringify({ source: [name] }) } },
      });
      await live.expectOk(triggersPath(), 'POST', {
        source: 'scheduler',
        name,
        scheduleExpression: `at(${inThreeSeconds})`,
        payload: '{"marker":"schedule-marker"}',
      });
      await events.send(
        new PutEventsCommand({
          Entries: [{ Source: name, DetailType: 'test', Detail: '{"marker":"rule-marker"}' }],
        }),
      );

      // Assert
      await waitForEvent('rule-marker');
      await waitForEvent('schedule-marker');
      const [rule] = await listTriggers('eventbridge');
      expect(rule).toMatchObject({ ruleName: name, eventBusName: 'default', state: 'ENABLED' });
      const [schedule] = await listTriggers('scheduler');
      expect(schedule).toMatchObject({ scheduleName: name, groupName: 'default' });
      await removeTrigger(rule!);
      await removeTrigger(schedule!);
      expect([
        ...(await listTriggers('eventbridge')),
        ...(await listTriggers('scheduler')),
      ]).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should invoke the function for the events of a log group',
    async () => {
      // Arrange
      const group = { logGroupName: `/lc-lam/${name}` };
      await logs.send(new CreateLogGroupCommand(group));
      await logs.send(new CreateLogStreamCommand({ ...group, logStreamName: 'stream' }));
      live.onCleanUp(() => logs.send(new DeleteLogGroupCommand(group)));

      // Act
      await live.expectOk(triggersPath(), 'POST', {
        source: 'logs',
        logGroupName: group.logGroupName,
        filterName: name,
        filterPattern: '',
      });
      await logs.send(
        new PutLogEventsCommand({
          ...group,
          logStreamName: 'stream',
          logEvents: [{ timestamp: Date.now(), message: 'hello' }],
        }),
      );

      // Assert: CloudWatch Logs sends compressed data under this key
      await waitForEvent('awslogs');
      const [trigger] = await listTriggers('logs');
      expect(trigger).toMatchObject({ filterName: name, filterPattern: '' });
      await removeTrigger(trigger!);
      expect(await listTriggers('logs')).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should connect a new API of each type and an existing one',
    async () => {
      // Arrange
      const httpApis = live.client('http-apis', (config) => new ApiGatewayV2Client(config));
      const restApis = live.client('rest-apis', (config) => new APIGatewayClient(config));
      const existing = await httpApis.send(
        new CreateApiCommand({ Name: `${name}-existing`, ProtocolType: 'HTTP' }),
      );
      const connect = (api: object, security = 'OPEN') =>
        live.expectOk(triggersPath(), 'POST', { source: 'apigateway', api, security });
      const newApi = (type: string, stage = 'default') => ({
        newApi: { type, name: `${name}-${type}`, stage, cors: false, detailedMetrics: true },
      });
      live.onCleanUp(async () => {
        const { Items: apis = [] } = await httpApis.send(new GetApisCommand({}));
        for (const api of apis.filter(({ Name }) => Name?.startsWith(name))) {
          await httpApis.send(new DeleteApiCommand({ ApiId: api.ApiId }));
        }
      });

      // Act
      await connect(newApi('HTTP'));
      await connect(newApi('HTTP'), 'AWS_IAM');
      await connect(newApi('WEBSOCKET'));
      await connect(newApi('REST'));
      await connect(newApi('REST'), 'API_KEY');
      const noStage = await live.send(triggersPath(), 'POST', {
        source: 'apigateway',
        api: { apiId: existing.ApiId, stage: 'missing' },
        security: 'OPEN',
      });

      // Assert
      const triggers = await listTriggers('apigateway');
      for (const apiId of triggers.filter((t) => t.apiType === 'REST').map((t) => t.apiId)) {
        live.onCleanUp(() => restApis.send(new DeleteRestApiCommand({ restApiId: apiId })));
      }
      expect(noStage.status).toBe(404);
      const summaries = triggers.map(
        ({ apiType, authorization, requiresApiKey }) =>
          `${apiType} ${authorization}${requiresApiKey ? ' with key' : ''}`,
      );
      expect(summaries.sort()).toEqual([
        'HTTP AWS_IAM',
        'HTTP NONE',
        'REST NONE',
        'REST NONE with key',
        'WEBSOCKET NONE',
      ]);
      for (const trigger of triggers) await removeTrigger(trigger);
      expect(await listTriggers('apigateway')).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should add a rule to the listener of a load balancer and clean up after it',
    async () => {
      // Arrange
      const elb = live.client('elb', (config) => new ElasticLoadBalancingV2Client(config));
      const ec2 = live.client('ec2', (config) => new EC2Client(config));
      const { Subnets: subnets = [] } = await ec2.send(
        new DescribeSubnetsCommand({ Filters: [{ Name: 'default-for-az', Values: ['true'] }] }),
      );
      const { LoadBalancers: [loadBalancer] = [] } = await elb.send(
        new CreateLoadBalancerCommand({
          Name: name.slice(0, 32),
          Subnets: subnets.slice(0, 2).map(({ SubnetId: id = '' }) => id),
        }),
      );
      const key = { LoadBalancerArn: loadBalancer?.LoadBalancerArn };
      live.onCleanUp(() => elb.send(new DeleteLoadBalancerCommand(key)));
      const { Listeners: [listener] = [] } = await elb.send(
        new CreateListenerCommand({
          ...key,
          Port: 80,
          Protocol: 'HTTP',
          DefaultActions: [{ Type: 'fixed-response', FixedResponseConfig: { StatusCode: '404' } }],
        }),
      );

      // Act
      await live.expectOk(triggersPath(), 'POST', {
        source: 'elasticloadbalancing',
        listenerArn: listener?.ListenerArn,
        path: '/orders',
      });

      // Assert
      const [trigger] = await listTriggers('elasticloadbalancing');
      expect(trigger).toMatchObject({ listener: 'HTTP:80', path: '/orders', host: null });
      await removeTrigger(trigger!);
      expect(await listTriggers('elasticloadbalancing')).toEqual([]);
    },
    LIVE_TEST_TIMEOUT_MS,
  );

  it(
    'should invoke the function for an AWS IoT rule and delete the rule with the permission',
    async () => {
      // Arrange
      const iot = live.client('iot', (config) => new IoTClient(config));
      const iotData = live.client('iot-data', (config) => new IoTDataPlaneClient(config));
      const ruleName = name.replace(/-/g, '_');
      live.onCleanUp(() =>
        iot.send(new DeleteTopicRuleCommand({ ruleName })).catch(() => undefined),
      );

      // Act
      await live.expectOk(triggersPath(), 'POST', {
        source: 'iot',
        rule: { newRule: { name: ruleName, sql: `SELECT * FROM '${name}/readings'` } },
      });
      await iotData.send(
        new PublishMessageCommand({
          topic: `${name}/readings`,
          qos: 0,
          payload: new TextEncoder().encode('{"marker":"iot-marker"}'),
        }),
      );

      // Assert
      await waitForEvent('iot-marker');
      const [trigger] = await listTriggers('iot');
      expect(trigger).toMatchObject({
        ruleName,
        sql: `SELECT * FROM '${name}/readings'`,
        isEnabled: true,
        otherActionCount: 0,
      });
      await removeTrigger(trigger!);
      expect(await listTriggers('iot')).toEqual([]);
      const { rules = [] } = await iot.send(new ListTopicRulesCommand({}));
      expect(rules.map((rule) => rule.ruleName)).not.toContain(ruleName);
      const { policy } = await live.expectOk<{ policy: { statements: unknown[] } }>(
        `/lambda/functions/${functionName}/policy`,
      );
      expect(JSON.stringify(policy.statements)).not.toContain('iot.amazonaws.com');
    },
    LIVE_TEST_TIMEOUT_MS,
  );
});
