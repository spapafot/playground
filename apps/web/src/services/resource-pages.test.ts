import { describe, expect, it } from 'vitest';

import { resourceHref, resourceNameFromArn } from './resource-pages';

const PREFIX = 'arn:aws:events:us-east-1:000000000000';
const STATES_PREFIX = 'arn:aws:states:us-east-1:000000000000';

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

describe('resourceHref', () => {
  it.each([
    ['arn:aws:sqs:us-east-1:000000000000:orders', '/sqs/queues/orders'],
    ['arn:aws:s3:::invoices/2026/may.pdf', '/s3/buckets/invoices'],
    ['arn:aws:lambda:us-east-1:000000000000:function:resize:live', '/lambda/functions/resize'],
    [
      'arn:aws:dynamodb:us-east-1:000000000000:table/orders/stream/2026-01-01T00:00:00.000',
      '/dynamodb/tables/orders',
    ],
    ['arn:aws:iam::000000000000:role/service-role/builder', '/iam/roles/builder'],
    ['arn:aws:iam::000000000000:user/ana', '/iam/users/ana'],
    [
      'arn:aws:ecr:us-east-1:000000000000:repository/team/web',
      '/ecr/private-registry/repositories/team%2Fweb',
    ],
    [`${PREFIX}:event-bus/orders`, '/eventbridge/event-buses/orders'],
    [`${STATES_PREFIX}:stateMachine:orders`, '/stepfunctions/state-machines/orders'],
    [`${STATES_PREFIX}:stateMachine:orders:live`, '/stepfunctions/state-machines/orders'],
    [
      `${STATES_PREFIX}:execution:orders:order-17`,
      '/stepfunctions/state-machines/orders/executions/order-17',
    ],
  ])('should lead %s to its page', (arn, href) => {
    expect(resourceHref(arn)).toBe(href);
  });

  it.each([
    'arn:aws:kinesis:us-east-1:000000000000:stream/clicks',
    `${PREFIX}:rule/nightly`,
    'arn:aws:kms:us-east-1:000000000000:alias/orders',
    `${STATES_PREFIX}:activity:approve`,
    `${STATES_PREFIX}:express:orders:order-17:4b5a6978`,
    `${STATES_PREFIX}:mapRun:orders/Each:4b5a6978`,
    'not an arn',
  ])('should have no page for %s', (arn) => {
    expect(resourceHref(arn)).toBeNull();
  });
});
