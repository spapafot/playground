import { describe, expect, it } from 'vitest';
import {
  decodePolicyDocument,
  describeTrustedEntities,
  diffTags,
  policyTypeOf,
  toAccountSummary,
  toAttachedManagedPolicy,
  toPolicySummary,
  toRoleDetail,
  toRoleSummary,
} from './iam-mappers.js';

const LAMBDA_TRUST = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    { Effect: 'Allow', Principal: { Service: 'lambda.amazonaws.com' }, Action: 'sts:AssumeRole' },
  ],
});

describe('decodePolicyDocument', () => {
  it('should decode the URL-encoded documents IAM returns', () => {
    expect(decodePolicyDocument(encodeURIComponent(LAMBDA_TRUST))).toBe(LAMBDA_TRUST);
  });

  it('should keep a document that is not percent-encoded', () => {
    expect(decodePolicyDocument('{"a":"100%"}')).toBe('{"a":"100%"}');
    expect(decodePolicyDocument(undefined)).toBe('');
  });
});

describe('describeTrustedEntities', () => {
  it('should list each principal type the way the console does', () => {
    // Arrange
    const trustPolicy = JSON.stringify({
      Statement: [
        {
          Principal: {
            Service: ['lambda.amazonaws.com', 'ops.apigateway.amazonaws.com'],
            AWS: 'arn:aws:iam::123456789012:root',
          },
        },
        { Principal: { Federated: 'arn:aws:iam::123456789012:saml-provider/corp' } },
        { Principal: { AWS: '123456789012' } },
      ],
    });

    // Act
    const entities = describeTrustedEntities(trustPolicy, false);

    // Assert
    expect(entities).toEqual([
      'AWS Service: lambda',
      'AWS Service: ops.apigateway',
      'Account: 123456789012',
      'Identity Provider: arn:aws:iam::123456789012:saml-provider/corp',
    ]);
  });

  it('should mark service-linked roles and survive policies that do not parse', () => {
    expect(describeTrustedEntities(LAMBDA_TRUST, true)).toEqual([
      'AWS Service: lambda (Service-Linked Role)',
    ]);
    expect(describeTrustedEntities('not json', false)).toEqual([]);
    expect(describeTrustedEntities('{"Statement":[{"Principal":"*"}]}', false)).toEqual(['AWS: *']);
  });
});

describe('role mappers', () => {
  it('should map a listed role, defaulting what ListRoles leaves out', () => {
    // Arrange
    const created = new Date('2026-11-14T10:00:00.000Z');

    // Act
    const summary = toRoleSummary({
      RoleName: 'lambda-role',
      RoleId: 'AROA1',
      Arn: 'arn:aws:iam::000000000000:role/lambda-role',
      Path: '/',
      CreateDate: created,
      AssumeRolePolicyDocument: encodeURIComponent(LAMBDA_TRUST),
    });

    // Assert
    expect(summary).toEqual({
      roleName: 'lambda-role',
      roleId: 'AROA1',
      arn: 'arn:aws:iam::000000000000:role/lambda-role',
      path: '/',
      description: null,
      createDate: '2026-11-14T10:00:00.000Z',
      maxSessionDuration: 3600,
      trustedEntities: ['AWS Service: lambda'],
      isServiceLinked: false,
      lastUsedDate: null,
    });
  });

  it('should add the decoded trust policy and the tags to the detail', () => {
    // Act
    const detail = toRoleDetail({
      RoleName: 'r',
      RoleId: 'AROA1',
      Arn: 'arn',
      Path: '/aws-service-role/',
      CreateDate: new Date(),
      AssumeRolePolicyDocument: encodeURIComponent(LAMBDA_TRUST),
      Tags: [{ Key: 'team', Value: 'payments' }],
    });

    // Assert
    expect(detail.trustPolicy).toBe(LAMBDA_TRUST);
    expect(detail.tags).toEqual({ team: 'payments' });
    expect(detail.isServiceLinked).toBe(true);
  });
});

describe('policy mappers', () => {
  it.each([
    ['arn:aws:iam::aws:policy/AdministratorAccess', '/', 'AWS managed'],
    [
      'arn:aws:iam::aws:policy/job-function/ViewOnlyAccess',
      '/job-function/',
      'AWS managed - job function',
    ],
    ['arn:aws:iam::000000000000:policy/orders', '/', 'Customer managed'],
  ])('should type %s as %s', (policyArn, path, type) => {
    expect(policyTypeOf(policyArn, path)).toBe(type);
  });

  it('should take the attachment count from the policy list when it knows the policy', () => {
    // Arrange
    const known = toPolicySummary({
      PolicyName: 'orders',
      Arn: 'arn:aws:iam::000000000000:policy/orders',
      AttachmentCount: 3,
    });
    const policiesByArn = new Map([[known.arn, known]]);

    // Act
    const attached = toAttachedManagedPolicy(
      { policyName: 'orders', policyArn: known.arn },
      policiesByArn,
      'readers',
    );
    const unknown = toAttachedManagedPolicy(
      { policyName: 'Gone', policyArn: 'arn:aws:iam::aws:policy/Gone' },
      policiesByArn,
    );

    // Assert
    expect(attached).toEqual({
      policyName: 'orders',
      policyArn: known.arn,
      type: 'Customer managed',
      attachmentCount: 3,
      viaGroupName: 'readers',
    });
    expect(unknown).toMatchObject({ type: 'AWS managed', attachmentCount: null });
  });
});

describe('small helpers', () => {
  it('should diff tag sets into removed keys and changed tags', () => {
    expect(diffTags({ a: '1', b: '2' }, { b: '3', c: '' })).toEqual({
      removedKeys: ['a'],
      changedTags: { b: '3', c: '' },
    });
  });

  it('should read the account summary counters', () => {
    expect(
      toAccountSummary({ Users: 2, Groups: 1, Roles: 3, Policies: 4, Providers: 5, MFADevices: 0 }),
    ).toEqual({ users: 2, groups: 1, roles: 3, policies: 4, identityProviders: 5 });
    expect(toAccountSummary(undefined)).toEqual({
      users: 0,
      groups: 0,
      roles: 0,
      policies: 0,
      identityProviders: 0,
    });
  });
});
