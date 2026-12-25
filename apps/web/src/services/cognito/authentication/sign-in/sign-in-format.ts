import type { UserPoolDetail } from '../../cognito-types';
import { FIRST_AUTH_FACTOR_LABELS, FIRST_AUTH_FACTOR_ORDER } from '../authentication-format';
import type { FirstAuthFactor, MfaConfigDetail } from '../authentication-types';

export function isFirstAuthFactor(value: string): value is FirstAuthFactor {
  return (FIRST_AUTH_FACTOR_ORDER as readonly string[]).includes(value);
}

/** Choice-based sign-in is "Active" once a factor other than the password is allowed. */
export function hasPasswordlessFactors(factors: readonly string[]): boolean {
  return factors.some((factor) => factor !== 'PASSWORD');
}

/** The factors' labels in the console's order. */
export function sortedFirstAuthFactors(factors: readonly string[]): string[] {
  return FIRST_AUTH_FACTOR_ORDER.filter((factor) => factors.includes(factor)).map(
    (factor) => FIRST_AUTH_FACTOR_LABELS[factor],
  );
}

export function enabledMfaMethods(mfaConfig: MfaConfigDetail): string[] {
  return [
    ...(mfaConfig.authenticatorAppsEnabled ? ['Authenticator apps'] : []),
    ...(mfaConfig.smsEnabled ? ['SMS message'] : []),
    ...(mfaConfig.emailEnabled ? ['Email message'] : []),
  ];
}

/**
 * Passkeys need a relying party: the pool's own relying party ID, or one of its domains, which
 * Cognito uses without one.
 */
export function hasPasskeyRelyingParty(pool: UserPoolDetail, mfaConfig: MfaConfigDetail): boolean {
  return (
    Boolean(mfaConfig.webAuthn?.relyingPartyId) ||
    pool.domain !== null ||
    pool.customDomain !== null
  );
}
