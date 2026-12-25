import { describe, expect, it } from 'vitest';

import { keepStoredTarget } from './keep-stored-target';

interface Target {
  arn: string;
  input?: string;
  maximumEventAgeInSeconds: number;
}

const stored: Target = { arn: 'queue-a', input: '{ "a": 1 }', maximumEventAgeInSeconds: 90 };
/** The form writes the input in its own layout, and the age in whole minutes. */
const opened: Target = { arn: 'queue-a', input: '{"a":1}', maximumEventAgeInSeconds: 60 };

describe('keepStoredTarget', () => {
  it('should keep the settings that the user left alone as they are stored', () => {
    const edited = { ...opened, maximumEventAgeInSeconds: 120 };

    expect(keepStoredTarget(stored, opened, edited)).toEqual({
      ...stored,
      maximumEventAgeInSeconds: 120,
    });
  });

  it('should save another resource with the settings that the form shows', () => {
    const edited = { ...opened, arn: 'queue-b' };

    expect(keepStoredTarget(stored, opened, edited)).toEqual(edited);
  });
});
