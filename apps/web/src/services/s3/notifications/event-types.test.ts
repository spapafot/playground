import { describe, expect, it } from 'vitest';

import { EVENT_TYPE_GROUPS, formatEventType, toggleEvent } from './event-types';

const [creation] = EVENT_TYPE_GROUPS;

describe('event types', () => {
  it('should replace the single events of a group with its wildcard and back', () => {
    if (!creation) throw new Error('The first group is missing');
    const single = toggleEvent(['s3:ObjectAcl:Put'], creation, 's3:ObjectCreated:Put', true);

    const all = toggleEvent(single, creation, 's3:ObjectCreated:*', true);
    const singleAgain = toggleEvent(all, creation, 's3:ObjectCreated:Copy', true);

    expect(all).toEqual(['s3:ObjectAcl:Put', 's3:ObjectCreated:*']);
    expect(singleAgain).toEqual(['s3:ObjectAcl:Put', 's3:ObjectCreated:Copy']);
  });

  it('should show an event it has no name for as it is', () => {
    expect(formatEventType('s3:Replication:*')).toBe('s3:Replication:*');
  });
});
