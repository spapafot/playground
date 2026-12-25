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

    /** The opened targets as they are stored. */
    const stored: Target[] = [
      { Id: 'Target1', Arn: QUEUE_ARN, RetryPolicy: { MaximumRetryAttempts: 3 } },
      { Id: 'Target2', Arn: `${QUEUE_ARN}-two` },
    ];
    const DLQ = { DeadLetterConfig: { Arn: `${QUEUE_ARN}-dlq` } };

    it('should keep the targets that were changed or added elsewhere', () => {
      // Arrange
      const current: Target[] = [
        stored[0]!,
        { ...stored[1]!, ...DLQ },
        { Id: 'Target3', Arn: `${QUEUE_ARN}-elsewhere` },
      ];

      // Act: the user changes the first target only
      const changes = diffTargets(
        current,
        [{ ...opened[0]!, maximumRetryAttempts: 5 }, opened[1]!],
        opened,
      );

      // Assert
      expect(changes.toRemove).toEqual([]);
      expect(changes.toPut).toHaveLength(1);
      expect(changes.toPut[0]).toMatchObject({
        Id: 'Target1',
        RetryPolicy: { MaximumRetryAttempts: 5 },
      });
    });

    it('should remove the target that the user removed', () => {
      const changes = diffTargets(stored, [opened[0]!], opened);

      expect(changes).toEqual({ toPut: [], toRemove: ['Target2'] });
    });

    const { roleArn, input, arn, retries } = {
      roleArn: { roleArn: `arn:aws:iam::${ACCOUNT_ID}:role/mine` },
      input: { input: { type: 'constant' as const, text: '{"a":2}' } },
      arn: { arn: `${QUEUE_ARN}-mine` },
      retries: { maximumRetryAttempts: 5 },
    };
    it.each([
      ['another resource', arn, 'its queue for failed events was changed', DLQ, 'changed'],
      ['another resource', arn, 'its input was changed', { Input: '{"a":1}' }, 'changed'],
      ['another input', input, 'its input was changed', { Input: '{"a":1}' }, 'changed'],
      ['another role', roleArn, 'its role was changed', { RoleArn: 'arn:other' }, 'changed'],
      ['other retries', retries, 'it was replaced', { Arn: 'arn:other' }, 'was replaced'],
    ])('should refuse %s when %s elsewhere', (_edit, edit, _case, elsewhere, verb) => {
      const current = [{ ...stored[0]!, ...elsewhere }, stored[1]!];
      const edited = [{ ...opened[0]!, ...edit }, opened[1]!];

      expect(() => diffTargets(current, edited, opened)).toThrow(
        `The target ${QUEUE_ARN} ${verb} since you opened this page.`,
      );
    });

    it('should refuse to remove a target that was changed elsewhere', () => {
      const current = [stored[0]!, { ...stored[1]!, ...DLQ }];

      expect(() => diffTargets(current, [opened[0]!], opened)).toThrow('-two changed since');
    });

    it('should refuse to bring back an edited target that was removed elsewhere', () => {
      const edited = [{ ...opened[0]!, maximumRetryAttempts: 5 }, opened[1]!];

      expect(() => diffTargets([stored[1]!], edited, opened)).toThrow(
        `The target ${QUEUE_ARN} was removed since you opened this page.`,
      );
    });

    it('should add the removed target again once the page knows that it is gone', () => {
      const reopened = [opened[1]!];
      const edited = [{ ...opened[0]!, maximumRetryAttempts: 5 }, opened[1]!];

      const { toPut, toRemove } = diffTargets([stored[1]!], edited, reopened);

      expect(toRemove).toEqual([]);
      expect(toPut).toMatchObject([{ Id: 'Target1', Arn: QUEUE_ARN }]);
    });

    it('should refuse more targets than a rule takes with those that were added elsewhere', () => {
      const elsewhere = ['3', '4', '5'].map((number) => ({
        Id: `Target${number}`,
        Arn: `${QUEUE_ARN}-${number}`,
      }));
      const save = (current: Target[]) => () =>
        diffTargets(current, [...opened, { arn: `${QUEUE_ARN}-mine` }], opened);

      expect(save([...stored, ...elsewhere])).toThrow('The targets of the rule changed');
      expect(save([...stored, ...elsewhere.slice(1)])().toPut).toHaveLength(1);
    });

    it('should not bring back an untouched target that was removed elsewhere', () => {
      const current: Target[] = [{ Id: 'Target2', Arn: `${QUEUE_ARN}-two` }];

      const changes = diffTargets(current, opened, opened);

      expect(changes).toEqual({ toPut: [], toRemove: [] });
    });

    it('should give a new target another ID than one that was added elsewhere', () => {
      const current = [...stored, { Id: 'Target3', Arn: `${QUEUE_ARN}-elsewhere` }];
      const edited = [...opened, { id: 'Target3', arn: `${QUEUE_ARN}-mine` }];

      const { toPut, toRemove } = diffTargets(current, edited, opened);

      expect(toRemove).toEqual([]);
      expect(toPut).toMatchObject([{ Id: 'Target4', Arn: `${QUEUE_ARN}-mine` }]);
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
