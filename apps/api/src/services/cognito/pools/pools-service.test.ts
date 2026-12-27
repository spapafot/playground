import {
  CognitoIdentityProviderClient,
  CreateResourceServerCommand,
  CreateUserPoolClientCommand,
  CreateUserPoolCommand,
  CreateUserPoolDomainCommand,
  DeleteUserPoolCommand,
  DeleteUserPoolDomainCommand,
  DescribeUserPoolCommand,
  GetProvisionedLimitCommand,
  ListTagsForResourceCommand,
  ListUserPoolsCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateUserPoolCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SetupInput } from './pool-setup.js';
import {
  getProvisionedLimit,
  listUserPools,
  listUserPoolTags,
  renameUserPool,
  setDeletionProtection,
  setFeaturePlan,
  setUserPoolTags,
  setUpApplication,
} from './pools-service.js';

const POOL_ID = 'us-east-1_abc123';
const POOL_ARN = `arn:aws:cognito-idp:us-east-1:000000000000:userpool/${POOL_ID}`;
const CREATED = new Date('2026-11-20T10:00:00.000Z');
const NAMES = { poolName: 'User pool - abc123', domainPrefix: '0a1b2c3d4e5f' };

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({
  region: 'us-east-1',
  credentials: { accessKeyId: 'key', secretAccessKey: 'secret' },
});

function createSetupInput(overrides: Partial<SetupInput> = {}): SetupInput {
  return {
    applicationType: 'spa',
    applicationName: 'My SPA app - abc123',
    signInIdentifiers: ['email'],
    selfRegistration: true,
    requiredAttributes: [],
    returnUrl: 'https://localhost:3000',
    ...overrides,
  };
}

function mockPool(): void {
  cognitoMock.on(DescribeUserPoolCommand).resolves({
    UserPool: { Id: POOL_ID, Name: 'lc-cog-pool', Arn: POOL_ARN, MfaConfiguration: 'OFF' },
  });
}

beforeEach(() => {
  cognitoMock.reset();
});

describe('listUserPools', () => {
  it('should read every page with the largest page size', async () => {
    // Arrange
    cognitoMock
      .on(ListUserPoolsCommand)
      .resolvesOnce({
        UserPools: [{ Id: POOL_ID, Name: 'first', CreationDate: CREATED }],
        NextToken: 'next',
      })
      .resolvesOnce({ UserPools: [{ Id: 'us-east-1_def456', Name: 'second' }] });

    // Act
    const pools = await listUserPools(client);

    // Assert
    expect(pools.map((pool) => pool.name)).toEqual(['first', 'second']);
    expect(pools[0]?.creationDate).toBe(CREATED.toISOString());
    const calls = cognitoMock.commandCalls(ListUserPoolsCommand);
    expect(calls.map((call) => call.args[0].input.MaxResults)).toEqual([60, 60]);
    expect(calls[1]?.args[0].input.NextToken).toBe('next');
  });
});

describe('pool settings', () => {
  it('should rename the pool and keep the rest of its configuration', async () => {
    // Arrange
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    // Act
    await renameUserPool(client, POOL_ID, 'renamed');

    // Assert
    const [update] = cognitoMock.commandCalls(UpdateUserPoolCommand);
    expect(update?.args[0].input).toMatchObject({ UserPoolId: POOL_ID, PoolName: 'renamed' });
  });

  it('should switch the feature plan through UserPoolTier', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setFeaturePlan(client, POOL_ID, 'PLUS');

    expect(cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.UserPoolTier).toBe(
      'PLUS',
    );
  });

  it('should save deletion protection', async () => {
    mockPool();
    cognitoMock.on(UpdateUserPoolCommand).resolves({});

    await setDeletionProtection(client, POOL_ID, 'ACTIVE');

    expect(
      cognitoMock.commandCalls(UpdateUserPoolCommand)[0]?.args[0].input.DeletionProtection,
    ).toBe('ACTIVE');
  });
});

describe('getProvisionedLimit', () => {
  it('should ask for the API category and answer its two values', async () => {
    // Arrange
    cognitoMock.on(GetProvisionedLimitCommand).resolves({
      Limit: {
        LimitDefinition: { LimitClass: 'API_CATEGORY', Attributes: { Category: 'UserCreation' } },
        ProvisionedLimitValue: 50,
        FreeLimitValue: 50,
      },
    });

    // Act
    const limit = await getProvisionedLimit(client, 'UserCreation');

    // Assert
    expect(limit).toEqual({
      category: 'UserCreation',
      provisionedLimitValue: 50,
      freeLimitValue: 50,
    });
    expect(cognitoMock.commandCalls(GetProvisionedLimitCommand)[0]?.args[0].input).toEqual({
      LimitDefinition: { LimitClass: 'API_CATEGORY', Attributes: { Category: 'UserCreation' } },
    });
  });
});

describe('tags', () => {
  it('should list the tags of the pool ARN', async () => {
    mockPool();
    cognitoMock.on(ListTagsForResourceCommand).resolves({ Tags: { team: 'lc' } });

    const tags = await listUserPoolTags(client, POOL_ID);

    expect(tags).toEqual({ team: 'lc' });
    expect(cognitoMock.commandCalls(ListTagsForResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: POOL_ARN,
    });
  });

  it('should untag removed keys and tag only new and changed values', async () => {
    // Arrange
    mockPool();
    cognitoMock
      .on(ListTagsForResourceCommand)
      .resolves({ Tags: { keep: 'same', change: 'old', remove: 'x' } });
    cognitoMock.on(UntagResourceCommand).resolves({});
    cognitoMock.on(TagResourceCommand).resolves({});

    // Act
    await setUserPoolTags(client, POOL_ID, { keep: 'same', change: 'new', add: '' });

    // Assert
    expect(cognitoMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: POOL_ARN,
      TagKeys: ['remove'],
    });
    expect(cognitoMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      ResourceArn: POOL_ARN,
      Tags: { change: 'new', add: '' },
    });
  });

  it('should send nothing when the tags did not change', async () => {
    mockPool();
    cognitoMock.on(ListTagsForResourceCommand).resolves({ Tags: { team: 'lc' } });

    await setUserPoolTags(client, POOL_ID, { team: 'lc' });

    expect(cognitoMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
    expect(cognitoMock.commandCalls(TagResourceCommand)).toHaveLength(0);
  });

  it('should keep tags that were changed elsewhere and the tags of AWS', async () => {
    mockPool();
    cognitoMock.on(ListTagsForResourceCommand).resolves({
      Tags: { team: 'web', elsewhere: 'yes', old: '1', 'aws:cloudformation:stack-name': 'pool' },
    });
    cognitoMock.on(UntagResourceCommand).resolves({});
    cognitoMock.on(TagResourceCommand).resolves({});

    await setUserPoolTags(client, POOL_ID, { team: 'lc', added: 'new' }, { team: 'lc', old: '1' });

    expect(cognitoMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual({
      added: 'new',
    });
    expect(cognitoMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual([
      'old',
    ]);
  });

  it('should remove nothing when a new tag is refused', async () => {
    mockPool();
    cognitoMock.on(ListTagsForResourceCommand).resolves({ Tags: { old: '1' } });
    cognitoMock.on(TagResourceCommand).rejects(new Error('Too many tags'));

    await expect(setUserPoolTags(client, POOL_ID, { added: 'new' })).rejects.toThrow(
      'Too many tags',
    );
    expect(cognitoMock.commandCalls(UntagResourceCommand)).toHaveLength(0);
  });
});

describe('setUpApplication', () => {
  function mockCreates(): void {
    cognitoMock
      .on(CreateUserPoolCommand)
      .resolves({ UserPool: { Id: POOL_ID, Name: NAMES.poolName } });
    cognitoMock.on(CreateUserPoolDomainCommand).resolves({ ManagedLoginVersion: 2 });
    cognitoMock.on(CreateResourceServerCommand).resolves({});
    cognitoMock.on(CreateUserPoolClientCommand).resolves({
      UserPoolClient: { ClientId: 'client-1', ClientName: 'My SPA app - abc123' },
    });
  }

  it('should create the pool, its managed login domain and the app client', async () => {
    // Arrange
    mockCreates();

    // Act
    const result = await setUpApplication(client, createSetupInput(), NAMES);

    // Assert
    expect(result).toEqual({
      userPool: { id: POOL_ID, name: NAMES.poolName },
      appClient: { clientId: 'client-1', clientName: 'My SPA app - abc123' },
    });
    expect(cognitoMock.commandCalls(CreateUserPoolCommand)[0]?.args[0].input.PoolName).toBe(
      NAMES.poolName,
    );
    expect(cognitoMock.commandCalls(CreateUserPoolDomainCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Domain: NAMES.domainPrefix,
      ManagedLoginVersion: 2,
    });
    expect(cognitoMock.commandCalls(CreateResourceServerCommand)).toHaveLength(0);
    expect(cognitoMock.commandCalls(DeleteUserPoolCommand)).toHaveLength(0);
  });

  it('should create the resource server before a machine-to-machine client', async () => {
    // Arrange
    mockCreates();

    // Act
    await setUpApplication(
      client,
      createSetupInput({ applicationType: 'machine-to-machine', applicationName: 'My M2M app' }),
      NAMES,
    );

    // Assert
    const server = cognitoMock.commandCalls(CreateResourceServerCommand)[0];
    expect(server?.args[0].input.Identifier).toBe('my-m2m-app');
    const appClient = cognitoMock.commandCalls(CreateUserPoolClientCommand)[0];
    expect(appClient?.args[0].input.AllowedOAuthScopes).toEqual(['my-m2m-app/read']);
    expect(appClient && server?.calledBefore(appClient)).toBe(true);
  });

  it('should delete the domain and then the new pool when the app client is refused', async () => {
    // Arrange
    mockCreates();
    cognitoMock.on(CreateUserPoolClientCommand).rejects(new Error('client refused'));
    cognitoMock.on(DeleteUserPoolDomainCommand).resolves({});
    cognitoMock.on(DeleteUserPoolCommand).resolves({});

    // Act
    const attempt = setUpApplication(client, createSetupInput(), NAMES);

    // Assert
    await expect(attempt).rejects.toThrow(/^client refused$/);
    const domainDeletion = cognitoMock.commandCalls(DeleteUserPoolDomainCommand)[0];
    const poolDeletion = cognitoMock.commandCalls(DeleteUserPoolCommand)[0];
    expect(domainDeletion?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
      Domain: NAMES.domainPrefix,
    });
    expect(poolDeletion && domainDeletion?.calledBefore(poolDeletion)).toBe(true);
  });

  it('should delete the new pool and rethrow when its domain is refused', async () => {
    // Arrange
    mockCreates();
    const failure = Object.assign(new Error('Domain already exists.'), {
      name: 'InvalidParameterException',
    });
    cognitoMock.on(CreateUserPoolDomainCommand).rejects(failure);
    cognitoMock.on(DeleteUserPoolDomainCommand).rejects(new Error('No such domain'));
    cognitoMock.on(DeleteUserPoolCommand).resolves({});

    // Act
    const attempt = setUpApplication(client, createSetupInput(), NAMES);

    // Assert
    await expect(attempt).rejects.toThrow('Domain already exists.');
    expect(cognitoMock.commandCalls(DeleteUserPoolCommand)[0]?.args[0].input).toEqual({
      UserPoolId: POOL_ID,
    });
    expect(cognitoMock.commandCalls(CreateUserPoolClientCommand)).toHaveLength(0);
  });

  it('should keep the original error and name the pool that stays when the clean-up fails', async () => {
    mockCreates();
    cognitoMock.on(CreateUserPoolClientCommand).rejects(new Error('client refused'));
    cognitoMock.on(DeleteUserPoolDomainCommand).resolves({});
    cognitoMock.on(DeleteUserPoolCommand).rejects(new Error('delete refused'));

    await expect(setUpApplication(client, createSetupInput(), NAMES)).rejects.toThrow(
      'client refused. The new user pool "User pool - abc123" could not be deleted again.',
    );
  });
});
