import type { UserPoolDetail, UserPoolTier } from '../cognito-types';

const MAX_NAME_LENGTH = 128;
/** PoolName and ClientName share this pattern in AWS and the emulator. */
const NAME_PATTERN = /^[\w\s+=,.@-]+$/;

/**
 * The console's constraint lists "( )" too, but AWS and the emulator refuse parentheses in
 * pool and app client names, so Playground leaves them out.
 */
export const NAME_CONSTRAINT =
  'Names are limited to 128 characters or fewer. Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ -';

/** The error for a pool or app client name, or null when the name is valid. */
export function validateName(name: string): string | null {
  if (name.trim() === '') return 'Enter a name.';
  if (name.length > MAX_NAME_LENGTH) return 'Names are limited to 128 characters or fewer.';
  if (!NAME_PATTERN.test(name)) {
    return 'Names may only contain alphanumeric characters, spaces, and the following special characters: + = , . @ -';
  }
  return null;
}

const TIER_NAMES: Record<UserPoolTier, string> = {
  LITE: 'Lite',
  ESSENTIALS: 'Essentials',
  PLUS: 'Plus',
};

export function formatTier(tier: UserPoolTier): string {
  return TIER_NAMES[tier];
}

export const KEY_TYPE_NAMES: Record<UserPoolDetail['keyConfiguration']['keyType'], string> = {
  AWS_OWNED_KEY: 'AWS owned key',
  CUSTOMER_MANAGED_KEY: 'Customer managed key',
};
