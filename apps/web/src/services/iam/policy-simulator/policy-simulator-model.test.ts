import { describe, expect, it } from 'vitest';
import {
  addContextKeys,
  buildSimulationInput,
  initialSimulatorValues,
  splitEntries,
  validateSimulator,
} from './policy-simulator-model';

const USER_ARN = 'arn:aws:iam::000000000000:user/developer';

describe('policy simulator model', () => {
  it('should split actions on lines and commas without blanks or repeats', () => {
    expect(splitEntries(' s3:GetObject,\n\nsqs:SendMessage , s3:GetObject\n')).toEqual([
      's3:GetObject',
      'sqs:SendMessage',
    ]);
  });

  it('should name the first entry that is not an action', () => {
    // Arrange
    const values = { ...initialSimulatorValues(USER_ARN), actions: 's3:GetObject\nGetObject' };

    // Act
    const errors = validateSimulator(values);

    // Assert
    expect(errors).toEqual({
      actions:
        '"GetObject" is not an action. Use the form service:action, for example s3:GetObject.',
    });
  });

  it('should ask for an identity, an action and each context value', () => {
    // Arrange
    const values = {
      ...initialSimulatorValues(null),
      contextEntries: [{ key: 'aws:SourceIp', type: 'ip' as const, values: ' ' }],
    };

    // Act
    const errors = validateSimulator(values);

    // Assert
    expect(errors).toEqual({
      identityArn: 'Choose a user, user group, or role.',
      actions: 'Enter at least one action.',
      contextEntries: { 0: { values: 'Enter a value.' } },
    });
  });

  it('should send a custom policy with its boundary and split only list values', () => {
    // Arrange
    const values = {
      ...initialSimulatorValues(null),
      sourceType: 'custom' as const,
      policyDocument: '{"Version":"2012-10-17","Statement":[]}',
      permissionsBoundary: '{"Version":"2012-10-17","Statement":[]}',
      actions: 's3:GetObject',
      resources: 'arn:aws:s3:::bucket/a\narn:aws:s3:::bucket/b',
      contextEntries: [
        { key: 'aws:PrincipalTag/team', type: 'string' as const, values: 'a,b' },
        { key: 'aws:SourceVpc', type: 'stringList' as const, values: 'vpc-1, vpc-2' },
      ],
    };

    // Act
    const input = buildSimulationInput(values);

    // Assert
    expect(input).toEqual({
      source: {
        type: 'custom',
        policies: ['{"Version":"2012-10-17","Statement":[]}'],
        permissionsBoundary: '{"Version":"2012-10-17","Statement":[]}',
      },
      actions: ['s3:GetObject'],
      resources: ['arn:aws:s3:::bucket/a', 'arn:aws:s3:::bucket/b'],
      contextEntries: [
        { key: 'aws:PrincipalTag/team', type: 'string', values: ['a,b'] },
        { key: 'aws:SourceVpc', type: 'stringList', values: ['vpc-1', 'vpc-2'] },
      ],
    });
  });

  it('should add only the context keys that have no entry yet', () => {
    // Arrange
    const entries = [{ key: 'aws:SourceIp', type: 'ip' as const, values: '10.0.0.1' }];

    // Act
    const result = addContextKeys(entries, ['aws:SourceIp', 's3:prefix']);

    // Assert
    expect(result).toEqual([...entries, { key: 's3:prefix', type: 'string', values: '' }]);
  });
});
