import type { Target } from '@aws-sdk/client-eventbridge';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_ID, REGION } from '../eventbridge-test-context.js';
import type { EcsTask } from '../targets/ecs-task.js';
import { toRuleTarget } from './rule-target.js';
import { assignTargetIds, diffTargets } from './target-changes.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;

describe('assignTargetIds', () => {
  it('should keep given IDs and number new targets without reusing taken ones', () => {
    // Act
    const targets = assignTargetIds(
      [{ arn: 'a' }, { id: 'Target2', arn: 'b' }, { arn: 'c' }],
      ['Target1'],
    );

    // Assert
    expect(targets.map((target) => target.id)).toEqual(['Target3', 'Target2', 'Target4']);
  });
});

describe('diffTargets', () => {
  it('should put new and changed targets and remove the ones left out', () => {
    // Arrange
    const current: Target[] = [
      { Id: 'Target1', Arn: QUEUE_ARN },
      { Id: 'Target2', Arn: `${QUEUE_ARN}-two` },
      { Id: 'Target3', Arn: `${QUEUE_ARN}-three` },
    ];

    // Act
    const changes = diffTargets(current, [
      { id: 'Target1', arn: QUEUE_ARN },
      { id: 'Target2', arn: `${QUEUE_ARN}-changed` },
      { arn: `${QUEUE_ARN}-new` },
    ]);

    // Assert
    expect(changes.toRemove).toEqual(['Target3']);
    expect(changes.toPut).toEqual([
      { Id: 'Target2', Arn: `${QUEUE_ARN}-changed` },
      // Target3 is being removed, so the new target must not take its ID
      { Id: 'Target4', Arn: `${QUEUE_ARN}-new` },
    ]);
  });

  it('should leave a target alone when only its defaults are spelled out', () => {
    const changes = diffTargets(
      [{ Id: 'Target1', Arn: QUEUE_ARN }],
      [
        {
          id: 'Target1',
          arn: QUEUE_ARN,
          maximumRetryAttempts: 185,
          maximumEventAgeInSeconds: 86_400,
        },
      ],
    );

    expect(changes.toPut).toEqual([]);
  });

  describe('since the rule was opened', () => {
    const opened = [
      { id: 'Target1', arn: QUEUE_ARN, maximumRetryAttempts: 3 },
      { id: 'Target2', arn: `${QUEUE_ARN}-two` },
    ];

    it('should keep the changes that were made elsewhere', () => {
      // Arrange
      const current: Target[] = [
        {
          Id: 'Target1',
          Arn: QUEUE_ARN,
          Input: '{"a":1}',
          RetryPolicy: { MaximumRetryAttempts: 3 },
        },
        { Id: 'Target2', Arn: `${QUEUE_ARN}-two` },
        { Id: 'Target3', Arn: `${QUEUE_ARN}-elsewhere` },
      ];

      // Act: one setting of the first target, and the second target removed
      const changes = diffTargets(
        current,
        [{ id: 'Target1', arn: QUEUE_ARN, maximumRetryAttempts: 5 }],
        opened,
      );

      // Assert
      expect(changes.toRemove).toEqual(['Target2']);
      expect(changes.toPut).toHaveLength(1);
      expect(changes.toPut[0]).toMatchObject({
        Id: 'Target1',
        Input: '{"a":1}',
        RetryPolicy: { MaximumRetryAttempts: 5 },
      });
    });

    it('should refuse to replace an input that was changed elsewhere', () => {
      const current: Target[] = [{ Id: 'Target1', Arn: QUEUE_ARN, Input: '{"a":1}' }];
      const loaded = [{ id: 'Target1', arn: QUEUE_ARN }];
      const edited = [{ ...loaded[0]!, input: { type: 'constant' as const, text: '{"a":2}' } }];

      expect(() => diffTargets(current, edited, loaded)).toThrow('The input of the target');
    });

    describe('with HTTP parameters', () => {
      const apiArn = `arn:aws:execute-api:${REGION}:${ACCOUNT_ID}:abc/prod/GET/*`;
      const http = { pathParameters: ['1'], headers: { team: 'orders' }, queryStrings: {} };
      const loaded = [{ id: 'Target1', arn: apiArn, http }];
      const stored: Target[] = [
        {
          Id: 'Target1',
          Arn: apiArn,
          HttpParameters: {
            PathParameterValues: ['1'],
            HeaderParameters: { team: 'orders', added: 'elsewhere' },
          },
        },
      ];

      it('should keep a header that was added elsewhere', () => {
        const edited = [{ ...loaded[0]!, http: { ...http, queryStrings: { page: '2' } } }];

        const { toPut } = diffTargets(stored, edited, loaded);

        expect(toPut[0]?.HttpParameters).toEqual({
          PathParameterValues: ['1'],
          HeaderParameters: { team: 'orders', added: 'elsewhere' },
          QueryStringParameters: { page: '2' },
        });
      });

      it('should refuse other headers when one was added elsewhere', () => {
        const edited = [{ ...loaded[0]!, http: { ...http, headers: { team: 'mine' } } }];

        expect(() => diffTargets(stored, edited, loaded)).toThrow('The HTTP parameters');
      });
    });

    it('should not bring back an untouched target that was removed elsewhere', () => {
      const current: Target[] = [{ Id: 'Target2', Arn: `${QUEUE_ARN}-two` }];

      const changes = diffTargets(current, opened, opened);

      expect(changes).toEqual({ toPut: [], toRemove: [] });
    });

    it('should leave the target alone that got the ID of an opened one meanwhile', () => {
      // Arrange
      const current: Target[] = [
        { Id: 'Target1', Arn: `${QUEUE_ARN}-elsewhere` },
        { Id: 'Target2', Arn: `${QUEUE_ARN}-two` },
      ];
      const edited = [{ ...opened[0]!, maximumRetryAttempts: 5 }, opened[1]!];

      // Act
      const { toPut, toRemove } = diffTargets(current, edited, opened);

      // Assert: the edited target comes back under an ID of its own
      expect(toRemove).toEqual([]);
      expect(toPut).toHaveLength(1);
      expect(toPut[0]).toMatchObject({ Id: 'Target3', Arn: QUEUE_ARN });
    });
  });

  describe('of an ECS target with a capacity provider strategy', () => {
    const clusterArn = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/orders`;
    const current: Target = {
      Id: 'Target1',
      Arn: clusterArn,
      EcsParameters: {
        TaskDefinitionArn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:task-definition/orders:1`,
        TaskCount: 1,
        CapacityProviderStrategy: [{ capacityProvider: 'FARGATE_SPOT', weight: 1 }],
      },
    };
    const task = toRuleTarget(current).ecsTask as EcsTask;

    it('should leave a missing launch type missing', () => {
      const changed = { id: 'Target1', arn: clusterArn, ecsTask: { ...task, taskCount: 2 } };

      const { toPut } = diffTargets([current], [changed]);

      expect(toPut[0]?.EcsParameters).toEqual({ ...current.EcsParameters, TaskCount: 2 });
    });

    it('should drop the strategy when a launch type is chosen, as only one can be set', () => {
      const ecsTask = { ...task, launchType: 'FARGATE' as const };

      const { toPut } = diffTargets([current], [{ id: 'Target1', arn: clusterArn, ecsTask }]);

      expect(toPut[0]?.EcsParameters?.LaunchType).toBe('FARGATE');
      expect(toPut[0]?.EcsParameters?.CapacityProviderStrategy).toBeUndefined();
    });

    it.each([
      ['FARGATE', '1.4.0'],
      ['EC2', undefined],
      ['EXTERNAL', undefined],
    ] as const)(
      'should send the platform version with %s as %s, as only Fargate has one',
      (launchType, platformVersion) => {
        // Arrange
        const withVersion: Target = {
          ...current,
          EcsParameters: { ...current.EcsParameters!, PlatformVersion: '1.4.0' },
        };
        const ecsTask = { ...task, launchType };

        // Act
        const { toPut } = diffTargets([withVersion], [{ id: 'Target1', arn: clusterArn, ecsTask }]);

        // Assert
        expect(toPut[0]?.EcsParameters?.PlatformVersion).toBe(platformVersion);
      },
    );

    it('should keep the EXTERNAL launch type', () => {
      const external: Target = {
        ...current,
        EcsParameters: {
          TaskDefinitionArn: current.EcsParameters?.TaskDefinitionArn,
          TaskCount: 1,
          LaunchType: 'EXTERNAL',
        },
      };
      const ecsTask = { ...(toRuleTarget(external).ecsTask as EcsTask), taskCount: 2 };

      const { toPut } = diffTargets([external], [{ id: 'Target1', arn: clusterArn, ecsTask }]);

      expect(toPut[0]?.EcsParameters).toEqual({ ...external.EcsParameters, TaskCount: 2 });
    });
  });

  it('should keep settings without a field and clear the ones that were removed', () => {
    // Arrange
    const clusterArn = `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:cluster/orders`;
    const task = {
      taskDefinitionArn: `arn:aws:ecs:${REGION}:${ACCOUNT_ID}:task-definition/orders:1`,
      taskCount: 2,
      launchType: 'EC2' as const,
      subnets: [],
      securityGroups: [],
      assignPublicIp: false,
    };
    const current: Target = {
      Id: 'Target1',
      Arn: clusterArn,
      Input: '{"a":1}',
      EcsParameters: { TaskDefinitionArn: task.taskDefinitionArn, TaskCount: 1, Group: 'nightly' },
    };

    // Act
    const { toPut } = diffTargets([current], [{ id: 'Target1', arn: clusterArn, ecsTask: task }]);

    // Assert
    expect(toPut).toHaveLength(1);
    expect(toPut[0]).toMatchObject({ EcsParameters: { TaskCount: 2, Group: 'nightly' } });
    expect(toPut[0]?.Input).toBeUndefined();
  });
});
