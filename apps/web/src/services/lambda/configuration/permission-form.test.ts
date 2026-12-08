import { describe, expect, it } from 'vitest';

import {
  EMPTY_PERMISSION_FORM,
  permissionFormValues,
  validatePermissionForm,
  type PermissionFormValues,
} from './permission-form';

const TOPIC_ARN = 'arn:aws:sns:us-east-1:000000000000:orders';

function serviceForm(overrides: Partial<PermissionFormValues> = {}): PermissionFormValues {
  return {
    ...EMPTY_PERMISSION_FORM,
    statementId: 'sns-orders',
    principal: 'sns.amazonaws.com',
    ...overrides,
  };
}

describe('validatePermissionForm', () => {
  it('should build the request for a service with its source', () => {
    // Act
    const result = validatePermissionForm(
      serviceForm({ sourceArn: ` ${TOPIC_ARN} `, sourceAccount: '000000000000' }),
    );

    // Assert
    expect(result).toEqual({
      errors: {},
      input: {
        statementId: 'sns-orders',
        principal: 'sns.amazonaws.com',
        action: 'lambda:InvokeFunction',
        sourceArn: TOPIC_ARN,
        sourceAccount: '000000000000',
      },
    });
  });

  it('should leave the source out for an account principal', () => {
    // Act
    const { input } = validatePermissionForm(
      serviceForm({ principalType: 'account', principal: '000000000000', sourceArn: 'nope' }),
    );

    // Assert
    expect(input).toEqual({
      statementId: 'sns-orders',
      principal: '000000000000',
      action: 'lambda:InvokeFunction',
      sourceArn: undefined,
      sourceAccount: undefined,
    });
  });

  it.each([
    ['an empty statement ID', { statementId: '' }, 'statementId', 'Enter a statement ID.'],
    [
      'a statement ID with a space',
      { statementId: 'sns orders' },
      'statementId',
      'Use only letters, numbers, hyphens (-) and underscores (_).',
    ],
    [
      'a statement ID with a period',
      { statementId: 'sns.orders' },
      'statementId',
      'Use only letters, numbers, hyphens (-) and underscores (_).',
    ],
    [
      'a statement ID over 100 characters',
      { statementId: 'a'.repeat(101) },
      'statementId',
      'A statement ID can have up to 100 characters.',
    ],
    [
      'a service principal that is not a service',
      { principal: '000000000000' },
      'principal',
      'Enter a service principal, such as sns.amazonaws.com.',
    ],
    [
      'a source ARN that is not an ARN',
      { sourceArn: 'orders' },
      'sourceArn',
      'Enter an ARN that starts with arn:.',
    ],
    [
      'a source account that is not 12 digits',
      { sourceAccount: '1234' },
      'sourceAccount',
      'Enter a 12-digit account ID.',
    ],
    [
      'an account principal that is neither an ID nor an IAM ARN',
      { principalType: 'account' as const, principal: 'sns.amazonaws.com' },
      'principal',
      'Enter a 12-digit account ID or the ARN of an IAM user or role.',
    ],
  ])('should refuse %s', (_case, overrides, field, message) => {
    // Act
    const { errors, input } = validatePermissionForm(serviceForm(overrides));

    // Assert
    expect(input).toBeNull();
    expect(errors).toMatchObject({ [field]: message });
  });

  it.each([
    ['a statement ID of 100 characters', { statementId: `${'a'.repeat(98)}-_` }],
    [
      'an IAM role principal',
      { principalType: 'account' as const, principal: 'arn:aws:iam::000000000000:role/app' },
    ],
  ])('should accept %s', (_case, overrides) => {
    expect(validatePermissionForm(serviceForm(overrides)).input).not.toBeNull();
  });
});

describe('permissionFormValues', () => {
  it('should show an account root principal as its account ID', () => {
    // Act
    const values = permissionFormValues('account-1', {
      principalType: 'account',
      principal: 'arn:aws:iam::000000000000:root',
      action: 'lambda:InvokeFunction',
      sourceArn: null,
      sourceAccount: null,
    });

    // Assert
    expect(values).toEqual({
      principalType: 'account',
      statementId: 'account-1',
      principal: '000000000000',
      sourceArn: '',
      sourceAccount: '',
    });
  });
});
