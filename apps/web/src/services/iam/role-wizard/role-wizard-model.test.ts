import { describe, expect, it } from 'vitest';

import {
  BUILT_IN_WEB_IDENTITY_PROVIDERS,
  buildCreateRoleInput,
  buildTrustPolicy,
  createDefaultValues,
  isStepValid,
  type RoleWizardValues,
  selectService,
  STEP_INDEX,
  toOidcWebIdentityProvider,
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

  describe('federated trusted entities', () => {
    const SAML_ARN = 'arn:aws:iam::000000000000:saml-provider/corp-idp';
    const OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/token.example.com';

    it('should trust an OpenID Connect provider for its audience', () => {
      const values = valuesWith({
        entityType: 'WEB_IDENTITY',
        webIdentityProvider: toOidcWebIdentityProvider(OIDC_ARN, 'token.example.com'),
        webIdentityAudience: 'app-1',
      });

      expect(JSON.parse(buildTrustPolicy(values))).toEqual({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: ['sts:AssumeRoleWithWebIdentity'],
            Principal: { Federated: OIDC_ARN },
            Condition: { StringEquals: { 'token.example.com:aud': 'app-1' } },
          },
        ],
      });
    });

    it('should name the application ID key of Login with Amazon', () => {
      const amazon = BUILT_IN_WEB_IDENTITY_PROVIDERS.find(({ value }) => value === 'amazon');
      const values = valuesWith({
        entityType: 'WEB_IDENTITY',
        webIdentityProvider: amazon ?? null,
        webIdentityAudience: 'amzn1.application.1',
      });

      expect(JSON.parse(buildTrustPolicy(values))).toMatchObject({
        Statement: [
          {
            Principal: { Federated: 'www.amazon.com' },
            Condition: { StringEquals: { 'www.amazon.com:app_id': 'amzn1.application.1' } },
          },
        ],
      });
    });

    it('should require a provider and then its audience', () => {
      const google = BUILT_IN_WEB_IDENTITY_PROVIDERS.find(({ value }) => value === 'google');

      expect(validateTrustedEntity(valuesWith({ entityType: 'WEB_IDENTITY' }))).toEqual({
        webIdentityProvider: 'Choose an identity provider.',
      });
      expect(
        validateTrustedEntity(
          valuesWith({ entityType: 'WEB_IDENTITY', webIdentityProvider: google ?? null }),
        ),
      ).toEqual({ webIdentityAudience: 'Enter the audience.' });
    });

    it('should limit console SAML access to the AWS sign-in audience', () => {
      const values = valuesWith({ entityType: 'SAML', samlProviderArn: SAML_ARN });

      expect(JSON.parse(buildTrustPolicy(values))).toMatchObject({
        Statement: [
          {
            Action: ['sts:AssumeRoleWithSAML'],
            Principal: { Federated: SAML_ARN },
            Condition: { StringEquals: { 'SAML:aud': 'https://signin.aws.amazon.com/saml' } },
          },
        ],
      });
    });

    it('should check the chosen attribute for programmatic SAML access', () => {
      const values = valuesWith({
        entityType: 'SAML',
        samlProviderArn: SAML_ARN,
        samlAccess: 'programmatic',
        samlAttribute: 'SAML:sub_type',
        samlAttributeValue: 'persistent',
      });

      expect(JSON.parse(buildTrustPolicy(values))).toMatchObject({
        Statement: [{ Condition: { StringEquals: { 'SAML:sub_type': 'persistent' } } }],
      });
      expect(validateTrustedEntity({ ...values, samlAttributeValue: ' ' })).toEqual({
        samlAttributeValue: 'Enter the value the attribute must have.',
      });
    });
  });
});
