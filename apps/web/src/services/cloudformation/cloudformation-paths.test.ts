import { describe, expect, it } from 'vitest';

import { formatTime } from './cloudformation-format';
import { cloudformationPaths, nameFromId, readStackTab } from './cloudformation-paths';

const STACK_ID = 'arn:aws:cloudformation:us-east-1:000000000000:stack/shop/1111';

describe('cloudformationPaths', () => {
  it('should put the ID of a stack into one segment', () => {
    const segment = 'arn%3Aaws%3Acloudformation%3Aus-east-1%3A000000000000%3Astack%2Fshop%2F1111';

    expect(cloudformationPaths.stack(STACK_ID)).toBe(`/cloudformation/stacks/${segment}`);
    expect(cloudformationPaths.stack(STACK_ID, 'events')).toBe(
      `/cloudformation/stacks/${segment}?tab=events`,
    );
  });
});

describe('nameFromId', () => {
  it('should read the name of a stack and a change set, and keep a plain name', () => {
    expect(nameFromId(STACK_ID)).toBe('shop');
    expect(nameFromId(STACK_ID.replace('stack/shop', 'changeSet/bigger'))).toBe('bigger');
    expect(nameFromId('shop')).toBe('shop');
  });
});

describe('readStackTab', () => {
  it('should open the first tab for an unknown one', () => {
    expect(readStackTab(new URLSearchParams('tab=events'))).toBe('events');
    expect(readStackTab(new URLSearchParams('tab=toString'))).toBe('info');
    expect(readStackTab(new URLSearchParams())).toBe('info');
  });
});

describe('formatTime', () => {
  it('should write a time as the console does', () => {
    expect(formatTime('2026-12-01T10:00:09.000Z')).toMatch(
      /^2026-1[12]-\d\d \d\d:\d\d:09 UTC[+-]\d{4}$/,
    );
    expect(formatTime(null)).toBe('-');
    expect(formatTime('never')).toBe('-');
  });
});
