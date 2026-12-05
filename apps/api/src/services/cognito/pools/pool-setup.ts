import { randomBytes, randomInt } from 'node:crypto';
import type {
  CreateResourceServerCommandInput,
  CreateUserPoolClientCommandInput,
  CreateUserPoolCommandInput,
  ExplicitAuthFlowsType,
} from '@aws-sdk/client-cognito-identity-provider';

export const APPLICATION_TYPES = [
  'traditional-web',
  'spa',
  'mobile',
  'machine-to-machine',
] as const;
export type ApplicationType = (typeof APPLICATION_TYPES)[number];

export const SIGN_IN_IDENTIFIERS = ['email', 'phone_number', 'username'] as const;
export type SignInIdentifier = (typeof SIGN_IN_IDENTIFIERS)[number];

/** The standard attributes a user pool can require at sign-up. */
export const STANDARD_ATTRIBUTES = [
  'address',
  'birthdate',
  'email',
  'family_name',
  'gender',
  'given_name',
  'locale',
  'middle_name',
  'name',
  'nickname',
  'phone_number',
  'picture',
  'preferred_username',
  'profile',
  'updated_at',
  'website',
  'zoneinfo',
] as const;
export type StandardAttribute = (typeof STANDARD_ATTRIBUTES)[number];

export interface SetupInput {
  applicationType: ApplicationType;
  applicationName: string;
  signInIdentifiers: SignInIdentifier[];
  selfRegistration: boolean;
  requiredAttributes: StandardAttribute[];
  returnUrl?: string;
}

/** The generated parts of what the wizard creates. */
export interface SetupNames {
  poolName: string;
  domainPrefix: string;
}

const POOL_NAME_PREFIX = 'User pool - ';
const POOL_NAME_SUFFIX_LENGTH = 6;
const POOL_NAME_ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
/**
 * Hexadecimal digits cannot spell the reserved words a prefix domain refuses ("aws", "amazon",
 * "cognito"), so a random prefix never fails on them.
 */
const DOMAIN_PREFIX_BYTES = 6;
const MANAGED_LOGIN_VERSION = 2;
const RESOURCE_SERVER_SCOPE = 'read';
const RESOURCE_SERVER_SCOPE_DESCRIPTION = 'Read access';
/** A resource server identifier allows no spaces; the app name becomes a slug. */
const IDENTIFIER_SEPARATOR = /[^a-z0-9]+/g;
const FALLBACK_IDENTIFIER = 'm2m-resource-server';

const USER_AUTH_FLOWS: ExplicitAuthFlowsType[] = [
  'ALLOW_USER_AUTH',
  'ALLOW_USER_SRP_AUTH',
  'ALLOW_REFRESH_TOKEN_AUTH',
];
const USER_OAUTH_SCOPES = ['openid', 'email', 'phone'];
const M2M_AUTH_FLOWS: ExplicitAuthFlowsType[] = ['ALLOW_REFRESH_TOKEN_AUTH'];

export function isMachineToMachine(input: Pick<SetupInput, 'applicationType'>): boolean {
  return input.applicationType === 'machine-to-machine';
}

/**
 * The console's rules for the sign-in options, by field. Machine-to-machine apps have no users,
 * so they have no sign-in options to check.
 */
export function findSetupProblems(
  input: Pick<SetupInput, 'applicationType' | 'signInIdentifiers' | 'requiredAttributes'>,
): { field: 'signInIdentifiers' | 'requiredAttributes'; message: string }[] {
  if (isMachineToMachine(input)) return [];
  if (input.signInIdentifiers.length === 0) {
    return [{ field: 'signInIdentifiers', message: 'Choose at least one sign-in identifier.' }];
  }
  const usernameAlone = input.signInIdentifiers.every((identifier) => identifier === 'username');
  const requiresContact =
    input.requiredAttributes.includes('email') || input.requiredAttributes.includes('phone_number');
  if (usernameAlone && !requiresContact) {
    return [
      {
        field: 'requiredAttributes',
        message:
          'With username alone, you must set email address or phone number as a required attribute.',
      },
    ];
  }
  return [];
}

function randomPoolNameSuffix(): string {
  return Array.from(
    { length: POOL_NAME_SUFFIX_LENGTH },
    () => POOL_NAME_ALPHABET[randomInt(POOL_NAME_ALPHABET.length)],
  ).join('');
}

export function generateSetupNames(): SetupNames {
  return {
    poolName: `${POOL_NAME_PREFIX}${randomPoolNameSuffix()}`,
    domainPrefix: randomBytes(DOMAIN_PREFIX_BYTES).toString('hex'),
  };
}

function unique<Item>(items: readonly Item[]): Item[] {
  return [...new Set(items)];
}

/**
 * Email or phone alone (or both) replace the user name; next to "username" they are aliases.
 * Only email is verified automatically: auto-verifying phone_number needs an SMS configuration
 * (an IAM role Cognito can assume), which the wizard does not create.
 */
function toSignInSettings(
  identifiers: readonly SignInIdentifier[],
): Partial<CreateUserPoolCommandInput> {
  const contactIdentifiers = unique(identifiers.filter((identifier) => identifier !== 'username'));
  const settings: Partial<CreateUserPoolCommandInput> = identifiers.includes('username')
    ? contactIdentifiers.length > 0
      ? { AliasAttributes: contactIdentifiers }
      : {}
    : { UsernameAttributes: contactIdentifiers };
  if (contactIdentifiers.includes('email')) settings.AutoVerifiedAttributes = ['email'];
  return settings;
}

export function toCreateUserPoolInput(
  input: SetupInput,
  poolName: string,
): CreateUserPoolCommandInput {
  const common: CreateUserPoolCommandInput = {
    PoolName: poolName,
    UserPoolTier: 'ESSENTIALS',
    UsernameConfiguration: { CaseSensitive: false },
  };
  // An M2M client authenticates with its own secret, so the pool gets no users of its own
  if (isMachineToMachine(input)) {
    return { ...common, AdminCreateUserConfig: { AllowAdminCreateUserOnly: true } };
  }
  const requiredAttributes = unique(input.requiredAttributes);
  return {
    ...common,
    ...toSignInSettings(input.signInIdentifiers),
    AdminCreateUserConfig: { AllowAdminCreateUserOnly: !input.selfRegistration },
    ...(requiredAttributes.length > 0
      ? {
          Schema: requiredAttributes.map((name) => ({ Name: name, Required: true, Mutable: true })),
        }
      : {}),
  };
}

export function toCreateDomainInput(poolId: string, domainPrefix: string) {
  return { UserPoolId: poolId, Domain: domainPrefix, ManagedLoginVersion: MANAGED_LOGIN_VERSION };
}

export function toResourceServerIdentifier(applicationName: string): string {
  const slug = applicationName
    .toLowerCase()
    .replace(IDENTIFIER_SEPARATOR, '-')
    .replace(/^-+|-+$/g, '');
  return slug || FALLBACK_IDENTIFIER;
}

export function toCreateResourceServerInput(
  poolId: string,
  applicationName: string,
): CreateResourceServerCommandInput {
  return {
    UserPoolId: poolId,
    Identifier: toResourceServerIdentifier(applicationName),
    Name: applicationName,
    Scopes: [
      { ScopeName: RESOURCE_SERVER_SCOPE, ScopeDescription: RESOURCE_SERVER_SCOPE_DESCRIPTION },
    ],
  };
}

/** The "<identifier>/read" scope the M2M client is allowed to request. */
export function toResourceServerScope(applicationName: string): string {
  return `${toResourceServerIdentifier(applicationName)}/${RESOURCE_SERVER_SCOPE}`;
}

/**
 * The emulator, like AWS, refuses the authorization code flow without a callback URL, so a
 * client without a return URL is created without OAuth and signs in through the API only.
 */
export function toCreateClientInput(
  poolId: string,
  input: SetupInput,
): CreateUserPoolClientCommandInput {
  const common = { UserPoolId: poolId, ClientName: input.applicationName };
  if (isMachineToMachine(input)) {
    return {
      ...common,
      GenerateSecret: true,
      ExplicitAuthFlows: M2M_AUTH_FLOWS,
      AllowedOAuthFlowsUserPoolClient: true,
      AllowedOAuthFlows: ['client_credentials'],
      AllowedOAuthScopes: [toResourceServerScope(input.applicationName)],
    };
  }
  const oauth: Partial<CreateUserPoolClientCommandInput> = input.returnUrl
    ? {
        AllowedOAuthFlowsUserPoolClient: true,
        AllowedOAuthFlows: ['code'],
        AllowedOAuthScopes: USER_OAUTH_SCOPES,
        CallbackURLs: [input.returnUrl],
      }
    : {};
  return {
    ...common,
    GenerateSecret: input.applicationType === 'traditional-web',
    ExplicitAuthFlows: USER_AUTH_FLOWS,
    SupportedIdentityProviders: ['COGNITO'],
    ...oauth,
  };
}
