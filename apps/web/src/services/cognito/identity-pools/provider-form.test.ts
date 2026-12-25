import { describe, expect, it } from 'vitest';

import {
  emptyProviderValues,
  hasErrors,
  type ProviderValues,
  toClaimMapping,
  toClaimMappingValues,
  toProviderInput,
  toRoleMapping,
  toRoleSettingsValues,
  validateProvider,
} from './provider-form';

const RULE = { claim: 'team', matchType: 'Equals', value: 'dev', roleArn: 'arn:role' } as const;

function valuesWith(changes: Partial<ProviderValues>): ProviderValues {
  return { ...emptyProviderValues(), ...changes };
}

describe('validateProvider', () => {
  it.each([
    ['cognito', { userPoolId: 'User pool ID is required', clientId: 'App client ID is required' }],
    ['google', { appId: 'Client ID is required' }],
    ['oidc', { arn: 'OIDC provider is required' }],
    ['saml', { arn: 'SAML provider is required' }],
    ['developer', { developerProviderName: 'Developer provider name is required' }],
    [
      'twitter',
      { appId: 'Consumer key is required', consumerSecret: 'Consumer secret is required' },
    ],
  ] as const)('should ask for the fields of a %s provider', (kind, ids) => {
    expect(validateProvider(kind, emptyProviderValues()).ids).toEqual(ids);
  });

  it('should refuse a semicolon in the consumer key, which would cut off the secret', () => {
    const values = valuesWith({ appId: 'key;x', consumerSecret: 'secret' });

    expect(validateProvider('twitter', values).ids.appId).toBe(
      "Consumer key can't have a semicolon",
    );
  });

  it('should check the rules and claims only when they are in use', () => {
    const values = valuesWith({ appId: 'app' });

    expect(hasErrors(validateProvider('google', values))).toBe(false);
    const errors = validateProvider('google', {
      ...values,
      roleSettings: { ...values.roleSettings, selection: 'Rules' },
      claimMapping: { ...values.claimMapping, mode: 'custom' },
    });
    const required = 'Enter a value for this required field.';
    expect(errors.rules).toEqual([{ claim: required, value: required, roleArn: required }]);
    expect(errors.claims).toEqual([
      {
        tagKey: 'A tag key is required for session tags.',
        claim: 'A claim is required for session tags.',
      },
    ]);
  });

  it('should refuse a tag key that is mapped twice', () => {
    const claims = [
      { tagKey: 'team', claim: 'a' },
      { tagKey: ' team ', claim: 'b' },
    ];
    const values = valuesWith({ appId: 'app', claimMapping: { mode: 'custom', claims } });

    expect(validateProvider('google', values).claims).toEqual([
      {},
      { tagKey: 'Tag keys must be unique.' },
    ]);
  });
});

describe('role settings', () => {
  it('should send no mapping for the default role and no rules for the token', () => {
    const values = { ...toRoleSettingsValues(null), rules: [RULE] };

    expect(toRoleMapping(values)).toBeNull();
    expect(toRoleMapping({ ...values, selection: 'Token' })).toEqual({
      type: 'Token',
      ambiguousRoleResolution: 'AuthenticatedRole',
      rules: [],
    });
  });

  it('should give back the mapping that it was opened with', () => {
    const mapping = {
      type: 'Rules',
      ambiguousRoleResolution: 'Deny',
      rules: [RULE],
    } as const;

    expect(toRoleMapping(toRoleSettingsValues({ ...mapping, rules: [RULE] }))).toEqual(mapping);
  });
});

describe('claim mapping', () => {
  it('should give back a custom mapping and send the default one without tags', () => {
    const custom = { mode: 'custom', tags: { team: 'group' } } as const;

    expect(toClaimMapping(toClaimMappingValues(custom))).toEqual(custom);
    expect(
      toClaimMapping(toClaimMappingValues({ mode: 'default', tags: { username: 'sub' } })),
    ).toEqual({ mode: 'default', tags: {} });
  });
});

describe('toProviderInput', () => {
  it('should send the secret of Twitter only, and no mappings for a developer provider', () => {
    const values = valuesWith({
      appId: ' key ',
      consumerSecret: 'secret',
      developerProviderName: 'login.app',
    });

    expect(toProviderInput('twitter', values)).toMatchObject({
      kind: 'twitter',
      appId: 'key',
      consumerSecret: 'secret',
    });
    expect(toProviderInput('amazon', values)).not.toHaveProperty('consumerSecret');
    expect(toProviderInput('developer', values)).toEqual({
      kind: 'developer',
      developerProviderName: 'login.app',
    });
  });
});
