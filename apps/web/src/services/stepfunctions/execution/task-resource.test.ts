import { describe, expect, it } from 'vitest';

import { taskResource } from './task-resource';

const ACCOUNT = 'us-east-1:000000000000';

function call(resourceType: string, resource: string, parameters: unknown) {
  return taskResource({ resourceType, resource, parameters: JSON.stringify(parameters) });
}

describe('taskResource', () => {
  it('should link the function of a task that names it directly', () => {
    expect(taskResource({ resource: `arn:aws:lambda:${ACCOUNT}:function:resize:live` })).toEqual({
      label: 'Lambda: resize',
      href: '/lambda/functions/resize',
    });
  });

  it.each([
    [
      'lambda',
      'invoke',
      { FunctionName: 'resize:live' },
      'Lambda: resize',
      '/lambda/functions/resize',
    ],
    [
      'sqs',
      'sendMessage.waitForTaskToken',
      { QueueUrl: 'https://localhost:9297/000000000000/orders' },
      'SQS: orders',
      '/sqs/queues/orders',
    ],
    ['dynamodb', 'putItem', { TableName: 'orders' }, 'DynamoDB: orders', '/dynamodb/tables/orders'],
    [
      'states',
      'startExecution.sync:2',
      { StateMachineArn: `arn:aws:states:${ACCOUNT}:stateMachine:pay` },
      'Step Functions: pay',
      '/stepfunctions/state-machines/pay',
    ],
    [
      'events',
      'putEvents',
      { Entries: [{ Source: 'shop' }] },
      'EventBridge: default',
      '/eventbridge/event-buses/default',
    ],
  ])('should link the resource of %s:%s', (type, resource, parameters, label, href) => {
    expect(call(type, resource, parameters)).toEqual({ label, href });
  });

  it('should show the call when it names no resource', () => {
    expect(call('aws-sdk:s3', 'listBuckets', {})).toEqual({
      label: 'aws-sdk:s3:listBuckets',
      href: null,
    });
  });

  it('should show the call when the parameters were cut', () => {
    expect(
      taskResource({ resourceType: 'sqs', resource: 'sendMessage', parameters: '{"QueueUrl": "h' }),
    ).toEqual({ label: 'sqs:sendMessage', href: null });
  });

  it('should have nothing for a state that calls nothing', () => {
    expect(taskResource(null)).toBeNull();
  });
});
