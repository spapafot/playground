import { describe, expect, it } from 'vitest';

import {
  buildCreateUserInput,
  createDefaultValues,
  isStepValid,
  STEP_INDEX,
  type UserWizardValues,
  validateUserDetails,
} from './user-wizard-model';

function valuesWith(changes: Partial<UserWizardValues>): UserWizardValues {
  return { ...createDefaultValues(), ...changes };
}

describe('user wizard model', () => {
  describe('validateUserDetails', () => {
    it.each([
      ['an empty name', '', 'Enter a user name.'],
      ['a name over 64 characters', 'u'.repeat(65), 'The user name can have up to 64 characters.'],
      [
        'a name with spaces',
        'my user',
        'Valid characters: A-Z, a-z, 0-9, and + = , . @ _ - (hyphen)',
      ],
    ])('should reject %s', (_case, userName, message) => {
      // Act
      const errors = validateUserDetails(valuesWith({ userName }));

      // Assert
      expect(errors.userName).toBe(message);
      expect(isStepValid(STEP_INDEX.details, valuesWith({ userName }))).toBe(false);
    });

    it('should accept the characters IAM allows', () => {
      // Act
      const errors = validateUserDetails(valuesWith({ userName: 'a+b=c,d.e@f_g-h' }));

      // Assert
      expect(errors).toEqual({});
    });
  });

  describe('buildCreateUserInput', () => {
    it('should send only the groups when "Add user to group" is chosen', () => {
      // Arrange
      const values = valuesWith({
        userName: ' developer ',
        groupNames: ['readers'],
        policyArns: ['arn:aws:iam::aws:policy/ReadOnlyAccess'],
      });

      // Act
      const input = buildCreateUserInput(values);

      // Assert
      expect(input).toEqual({ userName: 'developer', groupNames: ['readers'] });
    });

    it('should send only the policies when "Attach policies directly" is chosen', () => {
      // Arrange
      const values = valuesWith({
        userName: 'developer',
        permissionsOption: 'attachPoliciesDirectly',
        groupNames: ['readers'],
        policyArns: ['arn:aws:iam::aws:policy/ReadOnlyAccess'],
        tags: [{ key: 'team', value: 'payments' }],
      });

      // Act
      const input = buildCreateUserInput(values);

      // Assert
      expect(input).toEqual({
        userName: 'developer',
        tags: { team: 'payments' },
        policyArns: ['arn:aws:iam::aws:policy/ReadOnlyAccess'],
      });
    });
  });
});
