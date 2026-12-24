import { describe, expect, it } from 'vitest';
import {
  claimMappingNames,
  configuredRoleMappings,
  findRoleMapping,
  type ProviderDetails,
  providerKey,
  roleMappingNames,
  toProviderDetails,
  toSdkRoleMapping,
  toTwitterAppId,
  toUpdateIdentityPoolInput,
  withoutProvider,
  withProvider,
} from './identity-pool-model.js';

const USER_POOL: ProviderDetails = {
  kind: 'cognito',
  userPoolId: 'eu-west-1_AbC123',
  clientId: 'client1',
  serverSideTokenCheck: false,
};
const USER_POOL_NAME = 'cognito-idp.eu-west-1.amazonaws.com/eu-west-1_AbC123';
const OIDC_ARN = 'arn:aws:iam::000000000000:oidc-provider/idp.example.com/tenant';

describe('the names of a provider', () => {
  it('should name a user pool by its own Region, and by its app client in role mappings', () => {
    expect(roleMappingNames(USER_POOL)).toEqual([`${USER_POOL_NAME}:client1`, USER_POOL_NAME]);
    expect(claimMappingNames(USER_POOL)).toEqual([USER_POOL_NAME]);
  });

  it('should name an OIDC provider by its issuer first and by its ARN', () => {
    expect(roleMappingNames({ kind: 'oidc', arn: OIDC_ARN })).toEqual([
      'idp.example.com/tenant',
      OIDC_ARN,
    ]);
  });

  it('should give a custom developer provider no mapping names', () => {
    const developer: ProviderDetails = { kind: 'developer', developerProviderName: 'login.app' };

    expect(roleMappingNames(developer)).toEqual([]);
    expect(claimMappingNames(developer)).toEqual([]);
  });
});

describe('toProviderDetails', () => {
  it('should list every provider and leave out the Twitter secret', () => {
    const providers = toProviderDetails({
      IdentityPoolId: 'us-east-1:1',
      IdentityPoolName: 'pool',
      AllowUnauthenticatedIdentities: false,
      SupportedLoginProviders: { 'api.twitter.com': 'key;secret', 'graph.facebook.com': '123' },
      DeveloperProviderName: 'login.app',
      OpenIdConnectProviderARNs: [OIDC_ARN],
      SamlProviderARNs: ['arn:saml'],
      CognitoIdentityProviders: [{ ProviderName: USER_POOL_NAME, ClientId: 'client1' }],
    });

    expect(providers).toEqual([
      USER_POOL,
      { kind: 'facebook', appId: '123' },
      { kind: 'twitter', appId: 'key' },
      { kind: 'oidc', arn: OIDC_ARN },
      { kind: 'saml', arn: 'arn:saml' },
      { kind: 'developer', developerProviderName: 'login.app' },
    ]);
  });
});

describe('withProvider and withoutProvider', () => {
  it('should add a second app client of one user pool and change the first in its place', () => {
    const second = { ...USER_POOL, clientId: 'client2' };
    const both = withProvider(withProvider({}, USER_POOL), second);

    const changed = withProvider(both, { ...USER_POOL, serverSideTokenCheck: true });

    expect(changed.CognitoIdentityProviders).toEqual([
      { ProviderName: USER_POOL_NAME, ClientId: 'client1', ServerSideTokenCheck: true },
      { ProviderName: USER_POOL_NAME, ClientId: 'client2', ServerSideTokenCheck: false },
    ]);
    expect(withoutProvider(changed, second).CognitoIdentityProviders).toHaveLength(1);
  });

  it.each<ProviderDetails>([
    { kind: 'google', appId: 'app' },
    { kind: 'oidc', arn: OIDC_ARN },
    { kind: 'saml', arn: 'arn:saml' },
  ])('should add and remove a $kind provider and keep the others', (details) => {
    const others = withProvider(
      withProvider(withProvider({}, { kind: 'amazon', appId: 'other' }), {
        kind: 'oidc',
        arn: 'arn:other-oidc',
      }),
      { kind: 'saml', arn: 'arn:other-saml' },
    );

    const added = withProvider(others, details);

    expect(added).not.toEqual(others);
    expect(withoutProvider(added, details)).toEqual(others);
  });
});

describe('toTwitterAppId', () => {
  it('should keep the stored secret when no new one is given', () => {
    expect(toTwitterAppId('new', undefined, 'old;stored;secret')).toBe('new;stored;secret');
  });

  it('should use the new secret', () => {
    expect(toTwitterAppId('new', 'fresh', 'old;stored')).toBe('new;fresh');
  });
});

describe('role mappings', () => {
  const mapping = toSdkRoleMapping({
    type: 'Token',
    ambiguousRoleResolution: 'Deny',
    rules: [],
  });

  it('should send rules only for the type Rules', () => {
    expect(mapping).toEqual({ Type: 'Token', AmbiguousRoleResolution: 'Deny' });
  });

  it('should drop the mapping of a provider that the pool no longer has', () => {
    const mappings = { [providerKey(USER_POOL)]: mapping, 'accounts.google.com': mapping };

    expect(configuredRoleMappings(mappings, [USER_POOL])).toEqual({
      [providerKey(USER_POOL)]: mapping,
    });
  });

  it('should find the mapping of an OIDC provider under its ARN', () => {
    expect(findRoleMapping({ [OIDC_ARN]: mapping }, { kind: 'oidc', arn: OIDC_ARN })).toEqual({
      type: 'Token',
      ambiguousRoleResolution: 'Deny',
      rules: [],
    });
  });
});

describe('toUpdateIdentityPoolInput', () => {
  it('should leave out the tags, which then stay as they are', () => {
    const input = toUpdateIdentityPoolInput({
      IdentityPoolId: 'us-east-1:1',
      IdentityPoolName: 'pool',
      AllowUnauthenticatedIdentities: true,
      AllowClassicFlow: true,
      IdentityPoolTags: { 'aws:stack': 'one' },
    });

    expect(input).toMatchObject({ AllowUnauthenticatedIdentities: true, AllowClassicFlow: true });
    expect(input).not.toHaveProperty('IdentityPoolTags');
  });
});
