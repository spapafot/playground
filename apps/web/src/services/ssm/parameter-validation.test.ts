import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/client';
import { EMPTY_POLICIES } from './parameter-policies';
import {
  type ParameterSettings,
  refusedField,
  validateName,
  validateSettings,
} from './parameter-validation';

const SETTINGS: ParameterSettings = {
  description: '',
  tier: 'Standard',
  dataType: 'text',
  keyId: '',
  value: 'v',
  allowedPattern: '',
  policies: EMPTY_POLICIES,
};
/** The longest name that the emulator takes. */
const LONGEST_NAME = `/${'a'.repeat(966)}`;

describe('validateName', () => {
  it.each(['key', 'api.key', '/key', '/app/prod/url', '/my/aws/key', LONGEST_NAME])(
    'should accept %s',
    (name) => {
      expect(validateName(name)).toBeUndefined();
    },
  );

  it.each([
    ['', 'between 1 and 1,011'],
    [`${LONGEST_NAME}a`, 'between 1 and 1,011'],
    ['/my key', 'Use only'],
    ['awsome', 'aws or ssm'],
    ['/SSM/key', 'aws or ssm'],
    ['/app/', 'end with'],
    ['/app//key', 'between two'],
    ['app/key', 'Begin'],
    ['/a'.repeat(16), '15 levels'],
  ])('should refuse the name %s', (name, message) => {
    expect(validateName(name)).toContain(message);
  });
});

describe('validateSettings', () => {
  it('should count characters against the limit of the tier', () => {
    const value = '\u{1F600}'.repeat(4097);

    expect(validateSettings({ ...SETTINGS, value }, 'String').value).toContain('4096');
    expect(validateSettings({ ...SETTINGS, value, tier: 'Advanced' }, 'String')).toEqual({});
  });

  it('should ask for a key of a SecureString only', () => {
    expect(validateSettings(SETTINGS, 'String')).toEqual({});
    expect(validateSettings(SETTINGS, 'SecureString').keyId).toBeDefined();
  });

  it('should look at the policies of the advanced tier only', () => {
    const policies = { ...EMPTY_POLICIES, expiration: 'relative' as const };

    expect(validateSettings({ ...SETTINGS, policies }, 'String')).toEqual({});
    expect(
      validateSettings({ ...SETTINGS, policies, tier: 'Advanced' }, 'String').policies,
    ).toBeDefined();
  });
});

describe('refusedField', () => {
  it.each([
    ['ParameterAlreadyExists', 'The parameter already exists.', 'name'],
    ['ParameterPatternMismatchException', "Name '/a//b' carries an empty level", 'name'],
    ['ValidationException', 'Parameter name must not end with slash.', 'name'],
    [
      'ParameterPatternMismatchException',
      'Parameter value, cannot be validated against allowedPattern: ^a$',
      'value',
    ],
    ['ValidationException', 'The parameter value is not a valid integer.', 'value'],
    ['ValidationException', 'Value carries a value wrapped in double brackets', 'value'],
    ['ImageNotAvailable', 'The value of x was not saved.', 'value'],
    ['InvalidAllowedPatternException', 'The syntax is invalid.', 'allowedPattern'],
    ['InvalidKeyId', 'Alias is not found.', 'keyId'],
    [
      'ValidationException',
      'The url data type is only supported for advanced parameters.',
      'dataType',
    ],
  ])('should show %s "%s" at the %s', (code, message, field) => {
    expect(Object.keys(refusedField(new ApiError(400, code, message)))).toEqual([field]);
  });

  it('should leave every other refusal to the form', () => {
    expect(refusedField(new ApiError(503, 'EMULATOR_UNREACHABLE', 'Not reachable'))).toEqual({});
    expect(refusedField(null)).toEqual({});
  });
});
