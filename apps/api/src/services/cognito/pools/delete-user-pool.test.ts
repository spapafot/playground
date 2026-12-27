import {
  CognitoIdentityProviderClient,
  CreateUserPoolDomainCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
  DescribeUserPoolDomainCommand,
  ListUserPoolReplicasCommand,
  type UserPoolType,
} from '@aws-sdk/client-cognito-identity-provider';
import { GetWebACLForResourceCommand, WAFV2Client } from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { deleteUserPool } from './delete-user-pool.js';

const POOL_ID = 'us-east-1_abc123';
const PREFIX = 'orders-login';
const CUSTOM_DOMAIN = 'auth.example.com';
const CERTIFICATE_ARN = 'arn:aws:acm:us-east-1:000000000000:certificate/abc';

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const wafMock = mockClient(WAFV2Client);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });
const wafv2 = new WAFV2Client({ region: 'us-east-1' });

function mockPool(pool: Partial<UserPoolType> = {}): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: {
      Id: POOL_ID,
      Arn: `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${POOL_ID}`,
      DeletionProtection: 'INACTIVE',
      Domain: PREFIX,
      CustomDomain: CUSTOM_DOMAIN,
      ...pool,
    },
  });
}

function deletedDomains(): (string | undefined)[] {
  return cognitoMock
    .commandCalls(DeleteUserPoolDomainCommand)
    .map((call) => call.args[0].input.Domain);
}

beforeEach(() => {
  cognitoMock.reset();
  wafMock.reset();
  wafMock.on(GetWebACLForResourceCommand).resolves({});
  cognitoMock.on(DescribeUserPoolDomainCommand, { Domain: PREFIX }).resolves({
    DomainDescription: { Domain: PREFIX, ManagedLoginVersion: 2 },
  });
  cognitoMock.on(DescribeUserPoolDomainCommand, { Domain: CUSTOM_DOMAIN }).resolves({
    DomainDescription: {
      Domain: CUSTOM_DOMAIN,
      ManagedLoginVersion: 1,
      CustomDomainConfig: { CertificateArn: CERTIFICATE_ARN },
    },
  });
  cognitoMock
    .on(ListUserPoolReplicasCommand)
    .resolves({ UserPoolReplicas: [{ RegionName: 'us-east-1', Role: 'PRIMARY' }] });
  cognitoMock.on(DeleteUserPoolDomainCommand).resolves({});
  cognitoMock.on(CreateUserPoolDomainCommand).resolves({});
  cognitoMock.on(DeleteUserPoolCommand).resolves({});
});

describe('deleteUserPool', () => {
  it('should delete the confirmed domains before the pool', async () => {
    mockPool();

    await deleteUserPool(client, wafv2, POOL_ID, [PREFIX, CUSTOM_DOMAIN]);

    expect(deletedDomains()).toEqual([PREFIX, CUSTOM_DOMAIN]);
    const lastDomain = cognitoMock.commandCalls(DeleteUserPoolDomainCommand)[1];
    const pool = cognitoMock.commandCalls(DeleteUserPoolCommand)[0];
    expect(pool && lastDomain?.calledBefore(pool)).toBe(true);
  });

  it.each([[[]], [[PREFIX]]])(
    'should refuse a pool with other domains than the confirmed ones: %j',
    async (confirmedDomains: string[]) => {
      mockPool();

      const attempt = deleteUserPool(client, wafv2, POOL_ID, confirmedDomains);

      await expect(attempt).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(deletedDomains()).toEqual([]);
      expect(cognitoMock.commandCalls(DeleteUserPoolCommand)).toHaveLength(0);
    },
  );

  it('should delete a pool whose confirmed domain is gone already', async () => {
    mockPool({ Domain: undefined, CustomDomain: undefined });

    await deleteUserPool(client, wafv2, POOL_ID, [PREFIX]);

    expect(deletedDomains()).toEqual([]);
    expect(cognitoMock.commandCalls(DeleteUserPoolCommand)).toHaveLength(1);
  });

  it('should keep the domain of a pool with deletion protection', async () => {
    mockPool({ DeletionProtection: 'ACTIVE' });
    cognitoMock.on(DeleteUserPoolCommand).rejects(new Error('deletion protection is activated'));

    const attempt = deleteUserPool(client, wafv2, POOL_ID, [PREFIX, CUSTOM_DOMAIN]);

    await expect(attempt).rejects.toThrow(/^deletion protection is activated$/);
    expect(deletedDomains()).toEqual([]);
  });

  it('should keep the domain of a pool that has replicas', async () => {
    mockPool();
    cognitoMock.on(ListUserPoolReplicasCommand).resolves({
      UserPoolReplicas: [
        { RegionName: 'us-east-1', Role: 'PRIMARY' },
        { RegionName: 'us-west-2', Role: 'SECONDARY' },
      ],
    });

    const attempt = deleteUserPool(client, wafv2, POOL_ID, [PREFIX, CUSTOM_DOMAIN]);

    await expect(attempt).rejects.toThrow('Delete the replicas of the user pool');
    expect(deletedDomains()).toEqual([]);
  });
});

describe('deleteUserPool when the pool is refused after its domains are gone', () => {
  it('should create the domains again with their settings', async () => {
    mockPool();
    cognitoMock.on(DeleteUserPoolCommand).rejects(new Error('An import job is running.'));

    const attempt = deleteUserPool(client, wafv2, POOL_ID, [PREFIX, CUSTOM_DOMAIN]);

    await expect(attempt).rejects.toThrow(/^An import job is running\.$/);
    const created = cognitoMock
      .commandCalls(CreateUserPoolDomainCommand)
      .map((call) => call.args[0].input);
    expect(created).toEqual([
      {
        UserPoolId: POOL_ID,
        Domain: CUSTOM_DOMAIN,
        ManagedLoginVersion: 1,
        CustomDomainConfig: { CertificateArn: CERTIFICATE_ARN },
      },
      { UserPoolId: POOL_ID, Domain: PREFIX, ManagedLoginVersion: 2 },
    ]);
  });

  it('should say which domain is gone when it cannot be created again', async () => {
    mockPool({ CustomDomain: undefined });
    cognitoMock.on(DeleteUserPoolCommand).rejects(new Error('An import job is running.'));
    cognitoMock.on(CreateUserPoolDomainCommand).rejects(new Error('Domain already exists.'));

    const attempt = deleteUserPool(client, wafv2, POOL_ID, [PREFIX]);

    await expect(attempt).rejects.toThrow(
      `An import job is running. The domain ${PREFIX} was deleted and could not be created again. The user pool still exists.`,
    );
  });
});
