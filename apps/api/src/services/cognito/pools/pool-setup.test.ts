import { describe, expect, it } from 'vitest';
import {
  findSetupProblems,
  generateSetupNames,
  type SetupInput,
  toCreateClientInput,
  toCreateResourceServerInput,
  toCreateUserPoolInput,
  toResourceServerIdentifier,
} from './pool-setup.js';

const POOL_ID = 'us-east-1_abc123';
const POOL_NAME = 'User pool - abc123';
const RETURN_URL = 'https://localhost:3000/callback';

function createInput(overrides: Partial<SetupInput> = {}): SetupInput {
  return {
    applicationType: 'traditional-web',
    applicationName: 'My web app - abc123',
    signInIdentifiers: ['email'],
    selfRegistration: true,
    requiredAttributes: [],
    returnUrl: RETURN_URL,
    ...overrides,
  };
}

describe('toCreateUserPoolInput', () => {
  it.each([
    [['email'], { UsernameAttributes: ['email'], AutoVerifiedAttributes: ['email'] }],
    [['phone_number'], { UsernameAttributes: ['phone_number'] }],
    [
      ['email', 'phone_number'],
      { UsernameAttributes: ['email', 'phone_number'], AutoVerifiedAttributes: ['email'] },
    ],
    [['username', 'email'], { AliasAttributes: ['email'], AutoVerifiedAttributes: ['email'] }],
    [['username', 'phone_number'], { AliasAttributes: ['phone_number'] }],
  ] as const)(
    'should turn the identifiers %j into the matching sign-in settings',
    (identifiers, expected) => {
      const input = toCreateUserPoolInput(
        createInput({ signInIdentifiers: [...identifiers] }),
        POOL_NAME,
      );

      expect(input).toMatchObject(expected);
      // Phone verification needs an SMS role the wizard does not create
      expect(input.AutoVerifiedAttributes ?? []).not.toContain('phone_number');
    },
  );

  it('should set neither username nor alias attributes for username alone', () => {
    const input = toCreateUserPoolInput(
      createInput({ signInIdentifiers: ['username'], requiredAttributes: ['email'] }),
      POOL_NAME,
    );

    expect(input.UsernameAttributes).toBeUndefined();
    expect(input.AliasAttributes).toBeUndefined();
    expect(input.Schema).toEqual([{ Name: 'email', Required: true, Mutable: true }]);
  });

  it('should create an Essentials pool with case-insensitive user names', () => {
    const input = toCreateUserPoolInput(createInput(), POOL_NAME);

    expect(input).toMatchObject({
      PoolName: POOL_NAME,
      UserPoolTier: 'ESSENTIALS',
      UsernameConfiguration: { CaseSensitive: false },
      AdminCreateUserConfig: { AllowAdminCreateUserOnly: false },
    });
    expect(input.Schema).toBeUndefined();
  });

  it('should allow only administrators to create users when self-registration is off', () => {
    const input = toCreateUserPoolInput(createInput({ selfRegistration: false }), POOL_NAME);

    expect(input.AdminCreateUserConfig).toEqual({ AllowAdminCreateUserOnly: true });
  });

  it('should ignore the sign-in options of a machine-to-machine app', () => {
    const input = toCreateUserPoolInput(
      createInput({
        applicationType: 'machine-to-machine',
        signInIdentifiers: ['email'],
        requiredAttributes: ['name'],
      }),
      POOL_NAME,
    );

    expect(input.UsernameAttributes).toBeUndefined();
    expect(input.Schema).toBeUndefined();
    expect(input.AdminCreateUserConfig).toEqual({ AllowAdminCreateUserOnly: true });
  });
});

describe('toCreateClientInput', () => {
  it('should give a traditional web app a secret and the code flow to its return URL', () => {
    const input = toCreateClientInput(POOL_ID, createInput());

    expect(input).toEqual({
      UserPoolId: POOL_ID,
      ClientName: 'My web app - abc123',
      GenerateSecret: true,
      ExplicitAuthFlows: ['ALLOW_USER_AUTH', 'ALLOW_USER_SRP_AUTH', 'ALLOW_REFRESH_TOKEN_AUTH'],
      SupportedIdentityProviders: ['COGNITO'],
      AllowedOAuthFlowsUserPoolClient: true,
      AllowedOAuthFlows: ['code'],
      AllowedOAuthScopes: ['openid', 'email', 'phone'],
      CallbackURLs: [RETURN_URL],
    });
  });

  it.each(['spa', 'mobile'] as const)('should create the %s client without a secret', (type) => {
    const input = toCreateClientInput(POOL_ID, createInput({ applicationType: type }));

    expect(input.GenerateSecret).toBe(false);
    expect(input.AllowedOAuthFlows).toEqual(['code']);
  });

  it('should leave OAuth out when there is no return URL', () => {
    const input = toCreateClientInput(POOL_ID, createInput({ returnUrl: undefined }));

    expect(input.AllowedOAuthFlowsUserPoolClient).toBeUndefined();
    expect(input.CallbackURLs).toBeUndefined();
    expect(input.ExplicitAuthFlows).toContain('ALLOW_USER_SRP_AUTH');
  });

  it('should give a machine-to-machine app the client credentials flow on its scope', () => {
    const input = toCreateClientInput(
      POOL_ID,
      createInput({ applicationType: 'machine-to-machine', applicationName: 'My M2M app - x1' }),
    );

    expect(input).toEqual({
      UserPoolId: POOL_ID,
      ClientName: 'My M2M app - x1',
      GenerateSecret: true,
      ExplicitAuthFlows: ['ALLOW_REFRESH_TOKEN_AUTH'],
      AllowedOAuthFlowsUserPoolClient: true,
      AllowedOAuthFlows: ['client_credentials'],
      AllowedOAuthScopes: ['my-m2m-app-x1/read'],
    });
  });
});

describe('toCreateResourceServerInput', () => {
  it('should name the resource server after the app with a read scope', () => {
    expect(toCreateResourceServerInput(POOL_ID, 'My M2M app - x1')).toEqual({
      UserPoolId: POOL_ID,
      Identifier: 'my-m2m-app-x1',
      Name: 'My M2M app - x1',
      Scopes: [{ ScopeName: 'read', ScopeDescription: 'Read access' }],
    });
  });

  it('should fall back to a fixed identifier when the name has no letters or digits', () => {
    expect(toResourceServerIdentifier('@ - +')).toBe('m2m-resource-server');
  });
});

describe('findSetupProblems', () => {
  it('should ask for at least one sign-in identifier', () => {
    expect(findSetupProblems(createInput({ signInIdentifiers: [] }))).toEqual([
      { field: 'signInIdentifiers', message: 'Choose at least one sign-in identifier.' },
    ]);
  });

  it('should require email or phone number when username is the only identifier', () => {
    const problems = findSetupProblems(
      createInput({ signInIdentifiers: ['username'], requiredAttributes: ['name'] }),
    );

    expect(problems.map((problem) => problem.field)).toEqual(['requiredAttributes']);
  });

  it.each<[string, Partial<SetupInput>]>([
    [
      'username with a required phone number',
      { signInIdentifiers: ['username'], requiredAttributes: ['phone_number'] },
    ],
    ['username and email', { signInIdentifiers: ['username', 'email'] }],
    ['a machine-to-machine app', { applicationType: 'machine-to-machine', signInIdentifiers: [] }],
  ])('should accept %s', (_label, overrides) => {
    expect(findSetupProblems(createInput(overrides))).toEqual([]);
  });
});

describe('generateSetupNames', () => {
  it('should name the pool "User pool - <6 characters>" and pick a hexadecimal prefix', () => {
    const names = generateSetupNames();

    expect(names.poolName).toMatch(/^User pool - [a-z0-9]{6}$/);
    expect(names.domainPrefix).toMatch(/^[0-9a-f]{12}$/);
  });
});
