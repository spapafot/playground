import { describe, expect, it } from 'vitest';

import {
  describeSubscriptionFilter,
  type SubscriptionFilterDraft,
} from './subscription-filter-form';

const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/logs-to-stream';

function createDraft(draft: Partial<SubscriptionFilterDraft>): SubscriptionFilterDraft {
  return {
    name: 'orders',
    filterPattern: '',
    destinationArn: STREAM_ARN,
    role: { mode: 'new', roleName: 'CWLtoKinesisRole_a1b2' },
    distribution: 'ByLogStream',
    ...draft,
  };
}

describe('describeSubscriptionFilter', () => {
  it.each(['arn:aws:lambda:us-east-1:000000000000:function:orders', 'orders'])(
    'should name no role for the function %s, which needs none',
    (destinationArn) => {
      // Act
      const texts = describeSubscriptionFilter(createDraft({ destinationArn }));

      // Assert
      expect(texts['Service role']).toBe('');
    },
  );

  it('should name the role of a stream', () => {
    // Act
    const texts = describeSubscriptionFilter(
      createDraft({ role: { mode: 'existing', roleArn: ROLE_ARN } }),
    );

    // Assert
    expect(texts['Service role']).toBe(ROLE_ARN);
  });
});
