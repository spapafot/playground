import { describe, expect, it } from 'vitest';

import { stackEvent } from '../cloudformation-test-data';
import { shownEvents, toEventRows } from './event-rows';

const EVENTS = [
  stackEvent('Topic', { operationId: 'update', resourceType: 'AWS::SNS::Topic' }),
  stackEvent('Queue', { operationId: 'create', statusReason: 'The name is taken' }),
  stackEvent('Table', { operationId: 'create', resourceType: 'AWS::DynamoDB::Table' }),
];

describe('shownEvents', () => {
  it('should leave out what has no status', () => {
    const changeSet = stackEvent('', { logicalId: null, status: null });

    expect(shownEvents([changeSet, ...EVENTS])).toEqual(EVENTS);
  });

  it.each([
    ['queue', ['Queue']],
    ['NAME IS', ['Queue']],
    [' sns::topic ', ['Topic']],
    ['create', ['Topic', 'Queue', 'Table']],
    ['nothing', []],
  ])('should find "%s"', (text, expected) => {
    expect(shownEvents(EVENTS, text).map(({ id }) => id)).toEqual(expected);
  });
});

describe('toEventRows', () => {
  const show = (isAscending: boolean) =>
    toEventRows(EVENTS, isAscending).map(({ operationId, children }) => [
      operationId,
      children.map(({ id }) => id),
    ]);

  it('should put the events under their operation, newest or oldest first', () => {
    expect(show(false)).toEqual([
      ['update', ['Topic']],
      ['create', ['Queue', 'Table']],
    ]);
    expect(show(true)).toEqual([
      ['create', ['Table', 'Queue']],
      ['update', ['Topic']],
    ]);
  });
});
