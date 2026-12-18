import type { Target } from '@aws-sdk/client-eventbridge';
import { describe, expect, it } from 'vitest';
import { ACCOUNT_ID, REGION } from '../eventbridge-test-context.js';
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
