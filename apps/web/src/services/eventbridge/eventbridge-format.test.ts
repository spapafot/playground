import { describe, expect, it } from 'vitest';

import { resourceNameFromArn } from './eventbridge-format';

const PREFIX = 'arn:aws:events:us-east-1:000000000000';

describe('resourceNameFromArn', () => {
  it('should read the name of an API destination and a connection before their ID', () => {
    expect(resourceNameFromArn(`${PREFIX}:api-destination/orders/4b5a6978`)).toBe('orders');
    expect(resourceNameFromArn(`${PREFIX}:connection/orders-key/0f1e2d3c`)).toBe('orders-key');
  });

  it('should read the last segment of other resources', () => {
    expect(resourceNameFromArn(`${PREFIX}:event-bus/orders`)).toBe('orders');
    expect(resourceNameFromArn('arn:aws:sqs:us-east-1:000000000000:orders')).toBe('orders');
  });
});
