/** Shapes of the pools area's API; mirrors apps/api/src/services/cognito/pools. */

export type ApplicationType = 'traditional-web' | 'spa' | 'mobile' | 'machine-to-machine';
export type SignInIdentifier = 'email' | 'phone_number' | 'username';
export type SwitchableTier = 'ESSENTIALS' | 'PLUS';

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

export interface SetUpApplicationInput {
  applicationType: ApplicationType;
  applicationName: string;
  signInIdentifiers: SignInIdentifier[];
  selfRegistration: boolean;
  requiredAttributes: StandardAttribute[];
  returnUrl?: string;
}

export interface SetUpApplicationResult {
  userPool: { id: string; name: string };
  appClient: { clientId: string; clientName: string };
}

/** The API categories the emulator answers GetProvisionedLimit for. */
export const PROVISIONED_LIMIT_CATEGORIES = [
  'UserAuthentication',
  'UserCreation',
  'UserFederation',
  'UserAccountRecovery',
  'UserRead',
  'UserUpdate',
  'UserResourceRead',
] as const;
export type ProvisionedLimitCategory = (typeof PROVISIONED_LIMIT_CATEGORIES)[number];

/** Requests per second. */
export interface ProvisionedLimit {
  category: ProvisionedLimitCategory;
  provisionedLimitValue: number | null;
  freeLimitValue: number | null;
}

export interface EncryptionKeyInput {
  keyType: 'AWS_OWNED_KEY' | 'CUSTOMER_MANAGED_KEY';
  /** Only for a customer managed key. */
  kmsKeyArn?: string;
}
