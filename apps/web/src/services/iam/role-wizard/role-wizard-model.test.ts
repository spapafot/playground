import { describe, expect, it } from 'vitest';

import {
  buildCreateRoleInput,
  buildTrustPolicy,
  createDefaultValues,
  isStepValid,
  type RoleWizardValues,
  selectService,
  STEP_INDEX,
  validateRoleDetails,
  validateTrustedEntity,
} from './role-wizard-model';

function valuesWith(changes: Partial<RoleWizardValues>): RoleWizardValues {
  return { ...createDefaultValues(), ...changes };
}

describe('role wizard model', () => {
  describe('buildTrustPolicy', () => {
    it('should trust the chosen service with arrays, as the console generates it', () => {
      // Arrange
      const values = selectService(createDefaultValues(), 'lambda');

      // Act
      const trustPolicy = JSON.parse(buildTrustPolicy(values)) as unknown;

      // Assert
      expect(trustPolicy).toEqual({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: ['sts:AssumeRole'],
            Principal: { Service: ['lambda.amazonaws.com'] },
          },
        ],
      });
    });

    it('should trust the root of another account when one is entered', () => {
      // Arrange
      const values = valuesWith({
        entityType: 'AWS_ACCOUNT',
        accountScope: 'other',
        otherAccountId: ' 123456789012 ',
      });

      // Act
      const trustPolicy = buildTrustPolicy(values);

      // Assert
      expect(trustPolicy).toContain('"arn:aws:iam::123456789012:root"');
    });

    it('should use the custom trust policy as written', () => {
      // Arrange
      const values = valuesWith({ entityType: 'CUSTOM_TRUST_POLICY', customTrustPolicy: '{}' });

      // Act
      const trustPolicy = buildTrustPolicy(values);

      // Assert
      expect(trustPolicy).toBe('{}');
    });
  });

  describe('selectService', () => {
    it('should propose the use case description until the user edits it', () => {
      // Arrange
      const edited = valuesWith({ description: 'Mine', isDescriptionEdited: true });

      // Act
      const proposed = selectService(createDefaultValues(), 'lambda');
      const kept = selectService(edited, 'lambda');

      // Assert
      expect(proposed.description).toBe(
        'Allows Lambda functions to call AWS services on your behalf.',
      );
      expect(kept.description).toBe('Mine');
    });
  });

  describe('validation', () => {
    it.each([
      ['no service', valuesWith({}), 'serviceValue'],
      [
        'a short account ID',
        valuesWith({ entityType: 'AWS_ACCOUNT', accountScope: 'other', otherAccountId: '123' }),
        'otherAccountId',
      ],
      [
        'an invalid custom policy',
        valuesWith({ entityType: 'CUSTOM_TRUST_POLICY', customTrustPolicy: '{' }),
        'customTrustPolicy',
      ],
    ])('should reject step 1 with %s', (_case, values, field) => {
      // Act
      const errors = validateTrustedEntity(values);

      // Assert
      expect(Object.keys(errors)).toEqual([field]);
      expect(isStepValid(STEP_INDEX.trustedEntity, values)).toBe(false);
    });

    it.each([
      ['an empty name', '', 'Enter a role name.'],
      ['a name with spaces', 'my role', "Use alphanumeric and '+=,.@-_' characters."],
      ['a name over 64 characters', 'r'.repeat(65), 'The role name can have up to 64 characters.'],
    ])('should reject %s', (_case, roleName, message) => {
      // Act
      const errors = validateRoleDetails(valuesWith({ roleName }));

      // Assert
      expect(errors.roleName).toBe(message);
    });

    it('should accept the characters IAM allows in role names', () => {
      // Act
      const errors = validateRoleDetails(valuesWith({ roleName: 'a+b=c,d.e@f_g-h' }));

      // Assert
      expect(errors).toEqual({});
    });
  });

  describe('buildCreateRoleInput', () => {
    it('should send the trimmed name, the trust policy, the policies and the tags', () => {
      // Arrange
      const values = valuesWith({
        ...selectService(createDefaultValues(), 'lambda'),
        roleName: ' orders-role ',
        policyArns: ['arn:aws:iam::aws:policy/AdministratorAccess'],
        tags: [{ key: 'team', value: 'payments' }],
      });

      // Act
      const input = buildCreateRoleInput(values);

      // Assert
      expect(input).toEqual({
        roleName: 'orders-role',
        trustPolicy: buildTrustPolicy(values),
        description: 'Allows Lambda functions to call AWS services on your behalf.',
        tags: { team: 'payments' },
        policyArns: ['arn:aws:iam::aws:policy/AdministratorAccess'],
      });
    });

    it('should leave out an empty description, tags and policies', () => {
      // Arrange
      const values = valuesWith({ entityType: 'CUSTOM_TRUST_POLICY', roleName: 'r' });

      // Act
      const input = buildCreateRoleInput(values);

      // Assert
      expect(input.description).toBeUndefined();
      expect(input.tags).toBeUndefined();
      expect(input.policyArns).toBeUndefined();
    });
  });
});
