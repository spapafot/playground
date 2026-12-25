import {
  CognitoIdentityClient,
  CreateIdentityPoolCommand,
  DeleteIdentityPoolCommand,
  DescribeIdentityPoolCommand,
  GetIdentityPoolRolesCommand,
  GetPrincipalTagAttributeMapCommand,
  type IdentityPool,
  ResourceNotFoundException,
  SetIdentityPoolRolesCommand,
  SetPrincipalTagAttributeMapCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateIdentityPoolCommand,
} from '@aws-sdk/client-cognito-identity';
import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  addProvider,
  createIdentityPool,
  deleteProvider,
  setAuthenticatedRole,
  setGuestAccess,
  setIdentityPoolTags,
  setProviderRoleMapping,
  updateProviderAppId,
} from './identity-pools-service.js';

const POOL_ID = 'us-east-1:11111111-2222-4333-8444-555555555555';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/existing';
const NEW_ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/guest';
const USER_POOL_NAME = 'cognito-idp.us-east-1.amazonaws.com/us-east-1_AbC123';
const TOKEN_MAPPING = { Type: 'Token', AmbiguousRoleResolution: 'Deny' } as const;

const POOL: IdentityPool = {
  IdentityPoolId: POOL_ID,
  IdentityPoolName: 'pool',
  AllowUnauthenticatedIdentities: false,
  AllowClassicFlow: true,
  SupportedLoginProviders: { 'api.twitter.com': 'key;secret' },
  CognitoIdentityProviders: [
    { ProviderName: USER_POOL_NAME, ClientId: 'client1', ServerSideTokenCheck: false },
    { ProviderName: USER_POOL_NAME, ClientId: 'client2', ServerSideTokenCheck: false },
  ],
  IdentityPoolTags: { stage: 'test', 'aws:stack': 'one' },
};
const ROLES = {
  Roles: { authenticated: ROLE_ARN },
  RoleMappings: { [`${USER_POOL_NAME}:client1`]: TOKEN_MAPPING },
};

const identityMock = mockClient(CognitoIdentityClient);
const iamMock = mockClient(IAMClient);
const identity = new CognitoIdentityClient({ region: 'us-east-1' });
const iam = new IAMClient({ region: 'us-east-1' });
const clients = { identity, iam };

beforeEach(() => {
  identityMock.reset();
  iamMock.reset();
  identityMock.on(DescribeIdentityPoolCommand).resolves(POOL);
  identityMock.on(GetIdentityPoolRolesCommand).resolves(ROLES);
  identityMock
    .on(GetPrincipalTagAttributeMapCommand)
    .rejects(new ResourceNotFoundException({ message: 'none', $metadata: {} }));
  identityMock.on(UpdateIdentityPoolCommand).resolves(POOL);
  identityMock.on(SetIdentityPoolRolesCommand).resolves({});
  identityMock.on(SetPrincipalTagAttributeMapCommand).resolves({});
  iamMock.on(CreateRoleCommand).resolves({
    Role: {
      Path: '/service-role/',
      RoleName: 'guest',
      RoleId: 'AROAEXAMPLE',
      Arn: NEW_ROLE_ARN,
      CreateDate: new Date(0),
    },
  });
  iamMock.on(PutRolePolicyCommand).resolves({});
  iamMock.on(DeleteRolePolicyCommand).resolves({});
  iamMock.on(DeleteRoleCommand).resolves({});
});

describe('createIdentityPool', () => {
  const input = {
    name: 'pool',
    allowUnauthenticatedIdentities: true,
    allowClassicFlow: false,
    unauthenticatedRole: { mode: 'new' as const, roleName: 'guest' },
    providers: [],
    tags: {},
  };

  it('should let Cognito tag the sessions of a new authenticated role', async () => {
    identityMock.on(CreateIdentityPoolCommand).resolves(POOL);

    await createIdentityPool(clients, {
      ...input,
      unauthenticatedRole: undefined,
      authenticatedRole: { mode: 'new' as const, roleName: 'signed-in' },
    });

    const policy = JSON.parse(
      iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument ?? '',
    ) as { Statement: unknown[] };
    expect(policy.Statement).toMatchObject([
      { Action: ['sts:AssumeRoleWithWebIdentity', 'sts:TagSession'] },
    ]);
  });

  it('should let only the guests of the new pool take a new guest role', async () => {
    identityMock.on(CreateIdentityPoolCommand).resolves(POOL);

    await createIdentityPool(clients, input);

    const policy = JSON.parse(
      iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument ?? '',
    ) as { Statement: unknown[] };
    expect(policy.Statement).toMatchObject([
      {
        Condition: {
          StringEquals: { 'cognito-identity.amazonaws.com:aud': POOL_ID },
          'ForAnyValue:StringLike': { 'cognito-identity.amazonaws.com:amr': 'unauthenticated' },
        },
      },
    ]);
    expect(identityMock.commandCalls(SetIdentityPoolRolesCommand)[0]?.args[0].input).toMatchObject({
      Roles: { unauthenticated: NEW_ROLE_ARN },
    });
  });

  it('should delete the pool and the role when a later step fails', async () => {
    identityMock.on(CreateIdentityPoolCommand).resolves(POOL);
    identityMock.on(SetIdentityPoolRolesCommand).rejects(new Error('refused'));

    await expect(createIdentityPool(clients, input)).rejects.toThrow('refused');

    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
    expect(identityMock.commandCalls(DeleteIdentityPoolCommand)).toHaveLength(1);
  });

  it('should name what stays when the pool cannot be deleted again', async () => {
    identityMock.on(CreateIdentityPoolCommand).resolves(POOL);
    identityMock.on(SetIdentityPoolRolesCommand).rejects(new Error('refused'));
    identityMock.on(DeleteIdentityPoolCommand).rejects(new Error('no'));

    await expect(createIdentityPool(clients, input)).rejects.toThrow(
      `refused. The identity pool ${POOL_ID} still exists. Delete it before you try again.`,
    );
  });
});

describe('roles', () => {
  it('should keep the guest role and the mappings when the authenticated role changes', async () => {
    identityMock.on(GetIdentityPoolRolesCommand).resolves({
      Roles: { authenticated: ROLE_ARN, unauthenticated: ROLE_ARN },
      RoleMappings: ROLES.RoleMappings,
    });

    await setAuthenticatedRole(clients, POOL_ID, { mode: 'existing', roleArn: NEW_ROLE_ARN });

    expect(identityMock.commandCalls(SetIdentityPoolRolesCommand)[0]?.args[0].input).toEqual({
      IdentityPoolId: POOL_ID,
      Roles: { authenticated: NEW_ROLE_ARN, unauthenticated: ROLE_ARN },
      RoleMappings: ROLES.RoleMappings,
    });
  });

  it('should restore the roles when guest access cannot be turned on', async () => {
    identityMock.on(UpdateIdentityPoolCommand).rejects(new Error('refused'));

    await expect(
      setGuestAccess(clients, POOL_ID, { active: true, role: { mode: 'new', roleName: 'guest' } }),
    ).rejects.toThrow('refused');

    const calls = identityMock.commandCalls(SetIdentityPoolRolesCommand);
    expect(calls.map((call) => call.args[0].input.Roles)).toEqual([
      { authenticated: ROLE_ARN, unauthenticated: NEW_ROLE_ARN },
      { authenticated: ROLE_ARN },
    ]);
    expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(1);
  });

  it('should leave guest access off when only the guest role changes', async () => {
    await setGuestAccess(clients, POOL_ID, { role: { mode: 'existing', roleArn: NEW_ROLE_ARN } });

    expect(identityMock.commandCalls(SetIdentityPoolRolesCommand)[0]?.args[0].input).toMatchObject({
      Roles: { authenticated: ROLE_ARN, unauthenticated: NEW_ROLE_ARN },
    });
    expect(identityMock.commandCalls(UpdateIdentityPoolCommand)).toHaveLength(0);
  });

  it('should not give guests a role that was replaced elsewhere', async () => {
    identityMock
      .on(GetIdentityPoolRolesCommand)
      .resolves({ Roles: { unauthenticated: NEW_ROLE_ARN } });

    const save = setGuestAccess(clients, POOL_ID, { active: true, loadedRoleArn: ROLE_ARN });

    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(identityMock.commandCalls(UpdateIdentityPoolCommand)).toHaveLength(0);
  });

  it('should refuse role settings built from an older state', async () => {
    await expect(
      setProviderRoleMapping(identity, POOL_ID, `${USER_POOL_NAME}:client1`, null, null),
    ).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(identityMock.commandCalls(SetIdentityPoolRolesCommand)).toHaveLength(0);
  });
});

describe('providers', () => {
  it('should refuse a new Twitter consumer key without its own secret', async () => {
    const save = updateProviderAppId(identity, POOL_ID, 'api.twitter.com', { appId: 'new' });

    await expect(save).rejects.toMatchObject({
      message: 'A new consumer key needs its own consumer secret.',
    });
    expect(identityMock.commandCalls(UpdateIdentityPoolCommand)).toHaveLength(0);
  });

  it('should save a new Twitter consumer key with its secret', async () => {
    await updateProviderAppId(identity, POOL_ID, 'api.twitter.com', {
      appId: 'new',
      consumerSecret: 'new-secret',
    });

    expect(identityMock.commandCalls(UpdateIdentityPoolCommand)[0]?.args[0].input).toMatchObject({
      AllowClassicFlow: true,
      SupportedLoginProviders: { 'api.twitter.com': 'new;new-secret' },
      CognitoIdentityProviders: POOL.CognitoIdentityProviders,
    });
  });

  it('should not put a new Twitter secret beside an app ID that was changed elsewhere', async () => {
    const save = updateProviderAppId(identity, POOL_ID, 'api.twitter.com', {
      consumerSecret: 'new',
      loadedAppId: 'old-key',
    });

    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(identityMock.commandCalls(UpdateIdentityPoolCommand)).toHaveLength(0);
  });

  it('should remove the role mapping before the provider', async () => {
    await deleteProvider(identity, POOL_ID, `${USER_POOL_NAME}:client1`);

    const writes = identityMock
      .calls()
      .map((call) => call.args[0])
      .filter(
        (command) =>
          command instanceof SetIdentityPoolRolesCommand ||
          command instanceof UpdateIdentityPoolCommand,
      );
    expect(writes.map((command) => command.input)).toMatchObject([
      { RoleMappings: {} },
      { CognitoIdentityProviders: [{ ClientId: 'client2' }] },
    ]);
  });

  it('should keep the claim mapping that another app client of the user pool uses', async () => {
    identityMock
      .on(GetPrincipalTagAttributeMapCommand)
      .resolves({ UseDefaults: true, PrincipalTags: {} });

    await deleteProvider(identity, POOL_ID, `${USER_POOL_NAME}:client1`);

    expect(identityMock.commandCalls(SetPrincipalTagAttributeMapCommand)).toHaveLength(0);
  });

  it('should put the mappings back when the provider cannot be removed', async () => {
    identityMock.on(UpdateIdentityPoolCommand).rejects(new Error('refused'));

    await expect(deleteProvider(identity, POOL_ID, `${USER_POOL_NAME}:client1`)).rejects.toThrow(
      'refused',
    );

    const calls = identityMock.commandCalls(SetIdentityPoolRolesCommand);
    expect(calls.at(-1)?.args[0].input.RoleMappings).toEqual(ROLES.RoleMappings);
  });

  it('should refuse a provider that the pool already has', async () => {
    await expect(
      addProvider(identity, POOL_ID, { kind: 'twitter', appId: 'other', consumerSecret: 'x' }),
    ).rejects.toMatchObject({ name: 'ResourceConflictException' });
    expect(identityMock.commandCalls(UpdateIdentityPoolCommand)).toHaveLength(0);
  });

  it('should take the provider out again when its mapping is refused', async () => {
    identityMock.on(SetPrincipalTagAttributeMapCommand).rejects(new Error('refused'));

    await expect(
      addProvider(identity, POOL_ID, {
        kind: 'google',
        appId: 'app',
        claimMapping: { mode: 'default', tags: {} },
      }),
    ).rejects.toThrow('refused');

    const calls = identityMock.commandCalls(UpdateIdentityPoolCommand);
    expect(calls.at(-1)?.args[0].input.SupportedLoginProviders).toEqual(
      POOL.SupportedLoginProviders,
    );
  });
});

describe('setIdentityPoolTags', () => {
  it('should save only what changed and leave the tags of AWS', async () => {
    identityMock.on(TagResourceCommand).resolves({});
    identityMock.on(UntagResourceCommand).resolves({});

    await setIdentityPoolTags(identity, POOL_ID, { team: 'one' }, { stage: 'test' });

    expect(identityMock.commandCalls(TagResourceCommand)[0]?.args[0].input.Tags).toEqual({
      team: 'one',
    });
    expect(identityMock.commandCalls(UntagResourceCommand)[0]?.args[0].input.TagKeys).toEqual([
      'stage',
    ]);
  });
});
