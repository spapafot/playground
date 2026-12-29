import { describe, expect, it } from 'vitest';

import type { ParameterVersion } from '../ssm-types';
import { currentVersionOf, validateLabels } from './labels';

function version(number: number, labels: string[]): ParameterVersion {
  return {
    version: number,
    labels,
    tier: 'Standard',
    keyId: null,
    lastModifiedDate: null,
    lastModifiedUser: null,
  };
}

describe('validateLabels', () => {
  it('should accept letters, numbers, periods, hyphens and underscores', () => {
    expect(validateLabels(['prod', '_v1.0-rc'])).toEqual([null, null]);
  });

  it('should name what is wrong with each row', () => {
    const errors = validateLabels(['', '1st', 'AWS-x', 'my label', 'prod', 'prod']);

    expect(errors.map((error) => error !== null)).toEqual([true, true, true, true, false, true]);
  });
});

describe('currentVersionOf', () => {
  it('should find the other version that has the label', () => {
    const versions = [version(3, ['new']), version(2, []), version(1, ['prod'])];

    expect(currentVersionOf('prod', 3, versions)).toBe(1);
    expect(currentVersionOf('new', 3, versions)).toBeUndefined();
    expect(currentVersionOf('other', 3, versions)).toBeUndefined();
  });
});
