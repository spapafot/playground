import {
  CognitoIdentityProviderClient,
  CreateUserPoolDomainCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  UpdateUserPoolDomainCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createCustomDomain,
  deleteCustomDomain,
  getCustomDomain,
  updateCustomDomain,
} from './custom-domain-service.js';

const POOL_ID = 'us-east-1_abc123';
const DOMAIN = 'auth.example.com';
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/one';
const OTHER_CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/two';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

function poolWithCustomDomain(): void {
  cognitoMock
    .on(DescribeUserPoolCommand)
    .resolves({ UserPool: { Id: POOL_ID, Domain: 'a-prefix', CustomDomain: DOMAIN } });
  cognitoMock.on(DescribeUserPoolDomainCommand, { Domain: DOMAIN }).resolves({
    DomainDescription: {
      Domain: DOMAIN,
      Status: 'CREATING',
      ManagedLoginVersion: 2,
      CloudFrontDistribution: 'd111111abcdef8.cloudfront.net',
      CustomDomainConfig: { CertificateArn: CERTIFICATE_ARN },
    },
  });
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('getCustomDomain', () => {
  it('should answer the custom domain beside a prefix domain', async () => {
    poolWithCustomDomain();

    expect(await getCustomDomain(client, POOL_ID)).toEqual({
      domain: DOMAIN,
      certificateArn: CERTIFICATE_ARN,
      managedLoginVersion: 2,
      status: 'CREATING',
      aliasTarget: 'd111111abcdef8.cloudfront.net',
    });
  });

  it('should answer null for a pool that has only a prefix domain', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Domain: 'a-prefix' } });

    expect(await getCustomDomain(client, POOL_ID)).toBeNull();
    expect(cognitoMock.commandCalls(DescribeUserPoolDomainCommand)).toHaveLength(0);
  });

  it('should answer null for a domain that was deleted meanwhile', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { CustomDomain: DOMAIN } });
    cognitoMock.on(DescribeUserPoolDomainCommand).resolves({ DomainDescription: {} });

    expect(await getCustomDomain(client, POOL_ID)).toBeNull();
  });
});

describe('createCustomDomain', () => {
  it('should create the domain with its certificate', async () => {
    poolWithCustomDomain();

    await createCustomDomain(client, POOL_ID, {
      domain: DOMAIN,
      certificateArn: CERTIFICATE_ARN,
      managedLoginVersion: 2,
    });

    expect(cognitoMock.commandCalls(CreateUserPoolDomainCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Domain: DOMAIN,
      ManagedLoginVersion: 2,
      CustomDomainConfig: { CertificateArn: CERTIFICATE_ARN },
    });
  });
});

describe('updateCustomDomain', () => {
  it('should keep the certificate when only the branding version changes', async () => {
    poolWithCustomDomain();

    await updateCustomDomain(client, POOL_ID, { managedLoginVersion: 1 });

    expect(cognitoMock.commandCalls(UpdateUserPoolDomainCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Domain: DOMAIN,
      ManagedLoginVersion: 1,
      CustomDomainConfig: { CertificateArn: CERTIFICATE_ARN },
    });
  });

  it('should keep the branding version when only the certificate changes', async () => {
    poolWithCustomDomain();

    await updateCustomDomain(client, POOL_ID, { certificateArn: OTHER_CERTIFICATE_ARN });

    expect(cognitoMock.commandCalls(UpdateUserPoolDomainCommand)[0]?.args[0].input).toMatchObject({
      ManagedLoginVersion: 2,
      CustomDomainConfig: { CertificateArn: OTHER_CERTIFICATE_ARN },
    });
  });
});

describe('deleteCustomDomain', () => {
  it('should delete the custom domain and not the prefix domain', async () => {
    poolWithCustomDomain();

    await deleteCustomDomain(client, POOL_ID);

    expect(cognitoMock.commandCalls(DeleteUserPoolDomainCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Domain: DOMAIN,
    });
  });

  it('should refuse a pool without a custom domain as not found', async () => {
    cognitoMock.on(DescribeUserPoolCommand).resolves({ UserPool: { Domain: 'a-prefix' } });

    await expect(deleteCustomDomain(client, POOL_ID)).rejects.toMatchObject({
      name: 'ResourceNotFoundException',
    });
    expect(cognitoMock.commandCalls(DeleteUserPoolDomainCommand)).toHaveLength(0);
  });
});
