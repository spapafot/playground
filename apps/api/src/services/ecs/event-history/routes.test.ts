import {
  CloudWatchLogsClient,
  CreateLogGroupCommand,
  DeleteLogGroupCommand,
  DescribeLogGroupsCommand,
  DescribeLogStreamsCommand,
  DescribeResourcePoliciesCommand,
  GetLogEventsCommand,
  PutResourcePolicyCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { DescribeClustersCommand, ECSClient } from '@aws-sdk/client-ecs';
import {
  DeleteRuleCommand,
  DescribeRuleCommand,
  EnableRuleCommand,
  EventBridgeClient,
  ListRuleNamesByTargetCommand,
  ListTagsForResourceCommand,
  ListTargetsByRuleCommand,
  PutRuleCommand,
  PutTargetsCommand,
  RemoveTargetsCommand,
  type Target,
} from '@aws-sdk/client-eventbridge';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestEcsContext, ecsError, withApiErrors } from '../ecs-test-context.js';
import { captureRuleName } from './event-capture-service.js';
import { createEventHistoryRoutes } from './routes.js';

const ecsMock = mockClient(ECSClient);
const eventsMock = mockClient(EventBridgeClient);
const logsMock = mockClient(CloudWatchLogsClient);

const CAPTURE_PATH = '/clusters/prod/event-capture';
const EVENTS_PATH = '/clusters/prod/events';
const ECS_ARN = 'arn:aws:ecs:us-east-1:000000000000';
const LOG_GROUP = '/aws/events/ecs/containerinsights/prod/performance';
const LOG_GROUP_ARN = `arn:aws:logs:us-east-1:000000000000:log-group:${LOG_GROUP}`;
const RULE_NAME = 'ecs-event-capture-prod';

const LOG_GROUP_TARGET: Target = { Id: 'Target1', Arn: LOG_GROUP_ARN };
const QUEUE_TARGET: Target = { Id: 'Queue', Arn: 'arn:aws:sqs:us-east-1:000000000000:audit' };

/** A rule that sends to the log group, by default Playground's own. */
function mockCaptureRule(
  state: 'ENABLED' | 'DISABLED',
  { name = RULE_NAME, targets = [LOG_GROUP_TARGET] } = {},
): void {
  eventsMock
    .on(ListRuleNamesByTargetCommand, { TargetArn: LOG_GROUP_ARN })
    .resolves({ RuleNames: [name] });
  eventsMock.on(DescribeRuleCommand, { Name: name }).resolves({ Name: name, State: state });
  eventsMock.on(ListTargetsByRuleCommand, { Rule: name }).resolves({ Targets: targets });
}

function logEvent(id: string, timestamp: number, event: Record<string, unknown>) {
  return { timestamp, message: JSON.stringify({ id, time: `time-${id}`, ...event }) };
}

describe('ECS event history routes', () => {
  const routes = withApiErrors(createEventHistoryRoutes(createTestEcsContext()));

  beforeEach(() => {
    ecsMock.reset();
    eventsMock.reset();
    logsMock.reset();
    ecsMock.on(DescribeClustersCommand).resolves({
      clusters: [{ clusterArn: `${ECS_ARN}:cluster/prod`, clusterName: 'prod', status: 'ACTIVE' }],
    });
    eventsMock.on(ListRuleNamesByTargetCommand).resolves({ RuleNames: [] });
    eventsMock.on(DescribeRuleCommand).rejects(ecsError('ResourceNotFoundException'));
    eventsMock.on(ListTargetsByRuleCommand).resolves({ Targets: [] });
    eventsMock.on(ListTagsForResourceCommand).resolves({ Tags: [] });
    eventsMock.on(PutRuleCommand).resolves({ RuleArn: 'arn:rule' });
    eventsMock.on(PutTargetsCommand).resolves({ FailedEntryCount: 0 });
    eventsMock.on(RemoveTargetsCommand).resolves({ FailedEntryCount: 0 });
    logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [] });
    logsMock.on(DescribeResourcePoliciesCommand).resolves({ resourcePolicies: [] });
  });

  describe('event capture', () => {
    it.each([
      ['on with an enabled rule', 'ENABLED', [{ logGroupName: LOG_GROUP }], true],
      ['off with a disabled rule', 'DISABLED', [{ logGroupName: LOG_GROUP }], false],
      ['off without the log group', 'ENABLED', [], false],
    ] as const)('should be %s', async (_case, state, logGroups, isOn) => {
      // Arrange
      mockCaptureRule(state);
      logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [...logGroups] });

      // Act
      const response = await callRoute(routes, CAPTURE_PATH);

      // Assert
      expect(response).toMatchObject({
        status: 200,
        body: { eventCapture: { isOn, logGroupName: LOG_GROUP } },
      });
    });

    it('should make the log group, let EventBridge write to it and send the events there', async () => {
      // Act
      const response = await callRoute(routes, CAPTURE_PATH, 'PUT');

      // Assert
      expect(response.status).toBe(204);
      expect(logsMock.commandCalls(CreateLogGroupCommand)[0]?.args[0].input).toEqual({
        logGroupName: LOG_GROUP,
      });
      expect(logsMock.commandCalls(PutResourcePolicyCommand)).toHaveLength(1);
      const rule = eventsMock.commandCalls(PutRuleCommand)[0]?.args[0].input;
      expect(rule).toMatchObject({ Name: RULE_NAME, State: 'ENABLED' });
      expect(JSON.parse(rule?.EventPattern ?? '')).toEqual({
        source: ['aws.ecs'],
        $or: [
          { detail: { clusterArn: [`${ECS_ARN}:cluster/prod`] } },
          { resources: [{ prefix: `${ECS_ARN}:service/prod/` }] },
        ],
      });
      expect(eventsMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets).toMatchObject([
        { Arn: LOG_GROUP_ARN },
      ]);
    });

    it.each([
      ['enable a rule that was only disabled', 'DISABLED', [{ logGroupName: LOG_GROUP }], 1, 0],
      ['enable the rule and make its missing log group', 'DISABLED', [], 1, 1],
      ['make the missing log group of an enabled rule', 'ENABLED', [], 0, 1],
    ] as const)('should %s', async (_case, state, logGroups, enabledRules, newGroups) => {
      // Arrange
      mockCaptureRule(state);
      logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups: [...logGroups] });

      // Act
      const response = await callRoute(routes, CAPTURE_PATH, 'PUT');

      // Assert
      expect(response.status).toBe(204);
      expect(eventsMock.commandCalls(EnableRuleCommand, { Name: RULE_NAME })).toHaveLength(
        enabledRules,
      );
      expect(
        logsMock.commandCalls(CreateLogGroupCommand, { logGroupName: LOG_GROUP }),
      ).toHaveLength(newGroups);
      expect(eventsMock.commandCalls(PutRuleCommand)).toHaveLength(0);
    });

    it('should fail and take the new log group back when the rule can not be enabled', async () => {
      // Arrange
      mockCaptureRule('DISABLED');
      eventsMock.on(EnableRuleCommand).rejects(ecsError('ManagedRuleException', 'Managed.'));

      // Act
      const response = await callRoute(routes, CAPTURE_PATH, 'PUT');

      // Assert
      expect(response.status).toBe(400);
      expect(
        logsMock.commandCalls(DeleteLogGroupCommand, { logGroupName: LOG_GROUP }),
      ).toHaveLength(1);
    });

    it.each([
      ['delete the log group it made', [], 1],
      ['keep a log group that was there before', [{ logGroupName: LOG_GROUP }], 0],
    ])(
      'should delete the rule and %s when the target is refused',
      async (_case, logGroups, deletedGroups) => {
        // Arrange
        logsMock.on(DescribeLogGroupsCommand).resolves({ logGroups });
        eventsMock.on(PutTargetsCommand).rejects(ecsError('ValidationException', 'Bad target.'));

        // Act
        const response = await callRoute(routes, CAPTURE_PATH, 'PUT');

        // Assert
        expect(response.status).toBe(400);
        expect(eventsMock.commandCalls(DeleteRuleCommand)).toHaveLength(1);
        expect(logsMock.commandCalls(DeleteLogGroupCommand)).toHaveLength(deletedGroups);
      },
    );

    describe('when the rule is not only for this', () => {
      it.each([
        ['has another name', { name: 'audit-ecs', targets: [LOG_GROUP_TARGET] }],
        ['has other targets', { name: RULE_NAME, targets: [QUEUE_TARGET, LOG_GROUP_TARGET] }],
      ])('should remove only the log group from a rule that %s', async (_case, rule) => {
        // Arrange
        mockCaptureRule('ENABLED', rule);

        // Act
        const read = await callRoute(routes, CAPTURE_PATH);
        const turnedOff = await callRoute(routes, CAPTURE_PATH, 'DELETE');

        // Assert
        expect(read.body).toMatchObject({
          eventCapture: { rules: [{ name: rule.name, isDeletedWhenOff: false }] },
        });
        expect(turnedOff.status).toBe(204);
        expect(eventsMock.commandCalls(DeleteRuleCommand)).toHaveLength(0);
        expect(eventsMock.commandCalls(RemoveTargetsCommand)[0]?.args[0].input).toMatchObject({
          Rule: rule.name,
          Ids: ['Target1'],
        });
      });

      it('should add the log group again to its own rule that kept another target', async () => {
        // Arrange
        eventsMock
          .on(DescribeRuleCommand, { Name: RULE_NAME })
          .resolves({ Name: RULE_NAME, State: 'DISABLED' });
        eventsMock.on(ListTargetsByRuleCommand).resolves({ Targets: [QUEUE_TARGET] });

        // Act
        const response = await callRoute(routes, CAPTURE_PATH, 'PUT');

        // Assert
        expect(response.status).toBe(204);
        expect(eventsMock.commandCalls(PutRuleCommand)).toHaveLength(0);
        expect(eventsMock.commandCalls(EnableRuleCommand)).toHaveLength(1);
        expect(eventsMock.commandCalls(PutTargetsCommand)[0]?.args[0].input.Targets).toMatchObject([
          { Id: 'Target1', Arn: LOG_GROUP_ARN },
        ]);
      });

      it('should make its own rule and leave a disabled one with another name alone', async () => {
        // Arrange
        mockCaptureRule('DISABLED', { name: 'audit-ecs' });

        // Act
        await callRoute(routes, CAPTURE_PATH, 'PUT');

        // Assert
        expect(eventsMock.commandCalls(EnableRuleCommand)).toHaveLength(0);
        expect(eventsMock.commandCalls(PutRuleCommand)[0]?.args[0].input.Name).toBe(RULE_NAME);
      });
    });

    it('should delete the rule and keep the log group when it is turned off', async () => {
      // Arrange
      mockCaptureRule('ENABLED');

      // Act
      const response = await callRoute(routes, CAPTURE_PATH, 'DELETE');

      // Assert
      expect(response.status).toBe(204);
      expect(eventsMock.commandCalls(DeleteRuleCommand)[0]?.args[0].input.Name).toBe(RULE_NAME);
      expect(logsMock.commandCalls(DeleteLogGroupCommand)).toHaveLength(0);
    });
  });

  describe('captureRuleName', () => {
    it('should keep the names of two long cluster names apart within 64 characters', () => {
      // Arrange
      const longName = 'a'.repeat(100);

      // Act
      const names = [captureRuleName(`${longName}1`), captureRuleName(`${longName}2`)];

      // Assert
      expect(names.map((name) => name.length)).toEqual([64, 64]);
      expect(names[0]).not.toBe(names[1]);
    });
  });

  describe('GET /clusters/:cluster/events', () => {
    it('should list the events of every stream, newest first, with what happened', async () => {
      // Arrange
      logsMock
        .on(DescribeLogStreamsCommand)
        .resolves({ logStreams: [{ logStreamName: 'one' }, { logStreamName: 'two' }] });
      logsMock.on(GetLogEventsCommand, { logStreamName: 'one' }).resolves({
        events: [
          logEvent('deployment', 1000, {
            'detail-type': 'ECS Deployment State Change',
            resources: [`${ECS_ARN}:service/prod/web`],
            detail: { eventName: 'SERVICE_DEPLOYMENT_IN_PROGRESS', reason: 'In progress.' },
          }),
          logEvent('task', 3000, {
            'detail-type': 'ECS Task State Change',
            resources: [`${ECS_ARN}:task/prod/task-1`],
            detail: { lastStatus: 'STOPPED', stoppedReason: 'Out of memory' },
          }),
        ],
      });
      logsMock.on(GetLogEventsCommand, { logStreamName: 'two' }).resolves({
        events: [
          { timestamp: 1500, message: 'not an event' },
          logEvent('service', 2000, {
            'detail-type': 'ECS Service Action',
            resources: [`${ECS_ARN}:service/prod/web`],
            detail: { eventName: 'SERVICE_STEADY_STATE' },
          }),
        ],
      });

      // Act
      const response = await callRoute(routes, `${EVENTS_PATH}?startTime=500`);

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          isTruncated: false,
          events: [
            {
              id: 'task',
              time: 'time-task',
              eventType: 'Task State Change',
              resourceType: 'task',
              resourceName: 'task-1',
              status: 'STOPPED',
              reason: 'Out of memory',
            },
            {
              id: 'service',
              time: 'time-service',
              eventType: 'Service Action',
              resourceType: 'service',
              resourceName: 'web',
              status: 'SERVICE_STEADY_STATE',
              reason: null,
            },
            {
              id: 'deployment',
              time: 'time-deployment',
              eventType: 'Deployment State Change',
              resourceType: 'service',
              resourceName: 'web',
              status: 'SERVICE_DEPLOYMENT_IN_PROGRESS',
              reason: 'In progress.',
            },
          ],
        },
      });
      expect(logsMock.commandCalls(GetLogEventsCommand)[0]?.args[0].input).toMatchObject({
        logGroupName: LOG_GROUP,
        startTime: 500,
        startFromHead: false,
      });
    });

    it('should list nothing when the log group is gone', async () => {
      // Arrange
      logsMock.on(DescribeLogStreamsCommand).rejects(ecsError('ResourceNotFoundException'));

      // Act
      const response = await callRoute(routes, EVENTS_PATH);

      // Assert
      expect(response).toEqual({ status: 200, body: { events: [], isTruncated: false } });
    });

    it('should answer 404 when the cluster does not exist', async () => {
      ecsMock.on(DescribeClustersCommand).resolves({ clusters: [] });

      expect((await callRoute(routes, EVENTS_PATH)).status).toBe(404);
    });
  });
});
