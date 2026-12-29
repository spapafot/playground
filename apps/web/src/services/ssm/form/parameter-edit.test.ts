import { describe, expect, it } from 'vitest';

import type { ParameterEditState } from '../ssm-queries';
import type { ParameterDetail } from '../ssm-types';
import { describeEdit, toEditedSettings, toParameterChanges, validateEdit } from './parameter-edit';

const EXPIRATION = JSON.stringify({
  Type: 'Expiration',
  Version: '1.0',
  Attributes: { Timestamp: '2099-01-01T00:00:00Z' },
});

function editState(overrides: Partial<ParameterDetail> = {}, value = 'v1'): ParameterEditState {
  return {
    parameter: {
      name: '/app/url',
      arn: null,
      type: 'String',
      tier: 'Standard',
      dataType: 'text',
      version: 1,
      description: 'first',
      keyId: null,
      allowedPattern: null,
      lastModifiedDate: null,
      lastModifiedUser: null,
      policies: [],
      value,
      ...overrides,
    },
    value,
    decryptionError: null,
  };
}

describe('toParameterChanges', () => {
  it('should send nothing without a change', () => {
    const opened = toEditedSettings(editState());

    expect(toParameterChanges(opened, { ...opened })).toBeNull();
  });

  it('should send only the changed fields, also an emptied one', () => {
    const opened = toEditedSettings(editState());

    expect(toParameterChanges(opened, { ...opened, description: '', tier: 'Advanced' })).toEqual({
      description: '',
      tier: 'Advanced',
    });
  });

  it('should leave the policies out when they say the same', () => {
    // Arrange
    const opened = toEditedSettings(
      editState({
        tier: 'Advanced',
        policies: [{ type: 'Expiration', text: EXPIRATION, status: null }],
      }),
    );
    const policies = opened.policies;
    if (!policies) throw new Error('The form has fields for an expiration');

    // Act and Assert
    const withEmptyRow = {
      ...policies,
      notifications: [...policies.notifications, { type: null, amount: '', unit: 'Days' as const }],
    };
    expect(toParameterChanges(opened, { ...opened, policies: withEmptyRow })).toBeNull();
    expect(
      toParameterChanges(opened, { ...opened, policies: { ...policies, expiration: 'none' } }),
    ).toEqual({ policies: [] });
  });

  it('should never send policies that the form has no fields for', () => {
    const opened = toEditedSettings(
      editState({ tier: 'Advanced', policies: [{ type: 'Other', text: '{}', status: null }] }),
    );

    expect(opened.policies).toBeNull();
    expect(toParameterChanges(opened, { ...opened, value: 'v2' })).toEqual({ value: 'v2' });
  });
});

describe('validateEdit', () => {
  it('should let another change through when the stored value breaks a rule', () => {
    const opened = toEditedSettings(editState({ tier: 'Advanced', dataType: 'json' }, 'no json'));

    expect(validateEdit(opened, { ...opened, description: 'x' }, 'String')).toEqual({});
    expect(validateEdit(opened, { ...opened, value: 'still none' }, 'String').value).toBeDefined();
  });

  it('should ask for the value that could not be decrypted', () => {
    const opened = toEditedSettings(editState({ type: 'SecureString', keyId: 'alias/a' }, ''));

    expect(validateEdit(opened, { ...opened, keyId: 'alias/b' }, 'SecureString').value).toBe(
      'Enter a value.',
    );
  });
});

describe('describeEdit', () => {
  it('should not fail on a half-typed expiration', () => {
    const opened = toEditedSettings(editState({ tier: 'Advanced' }));
    if (!opened.policies) throw new Error('A parameter without policies has fields for them');
    const policies = {
      ...opened.policies,
      expiration: 'relative' as const,
      expiresIn: { amount: 'x', unit: 'Days' as const },
    };

    expect(describeEdit({ ...opened, policies })['Parameter policies']).toBe('');
  });
});
