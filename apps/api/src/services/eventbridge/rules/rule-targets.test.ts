import { describe, expect, it } from 'vitest';
import { ACCOUNT_ID, REGION } from '../eventbridge-test-context.js';
import { assignTargetIds, diffTargets, toRuleTarget } from './rule-targets.js';

const QUEUE_ARN = `arn:aws:sqs:${REGION}:${ACCOUNT_ID}:orders`;

describe('toRuleTarget', () => {
  it('should read the message group ID and role of a target', () => {
    // Act
    const target = toRuleTarget({
      Id: 'Target2',
      Arn: `${QUEUE_ARN}.fifo`,
      SqsParameters: { MessageGroupId: 'group-1' },
      RoleArn: 'arn:aws:iam::000000000000:role/invoke',
    });

    // Assert
    expect(target).toEqual({
      id: 'Target2',
      arn: `${QUEUE_ARN}.fifo`,
      kind: 'sqs',
      sqsMessageGroupId: 'group-1',
      roleArn: 'arn:aws:iam::000000000000:role/invoke',
    });
  });
});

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
    const current = [
      toRuleTarget({ Id: 'Target1', Arn: QUEUE_ARN }),
      toRuleTarget({ Id: 'Target2', Arn: `${QUEUE_ARN}-two` }),
      toRuleTarget({ Id: 'Target3', Arn: `${QUEUE_ARN}-three` }),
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
      { id: 'Target2', arn: `${QUEUE_ARN}-changed` },
      // Target3 is being removed, so the new target must not take its ID
      { id: 'Target4', arn: `${QUEUE_ARN}-new` },
    ]);
  });
});
