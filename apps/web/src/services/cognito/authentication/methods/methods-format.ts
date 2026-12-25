import { DEFAULT_REGION } from '../../../../config';
import type { PasswordPolicy, SmsSendingService, UserPoolDetail } from '../../cognito-types';
import {
  COGNITO_DEFAULT_FROM_ADDRESS,
  parseFromAddress,
  prefixDomainHost,
  REGION_OPTION,
} from '../authentication-format';
import type { MfaConfigDetail, UserVerification } from '../authentication-types';

export const EMAIL_PROVIDER_LABELS: Record<
  UserPoolDetail['emailConfiguration']['sendingAccount'],
  string
> = {
  COGNITO_DEFAULT: 'Send email with Cognito',
  DEVELOPER: 'Send email with Amazon SES',
};

export const SMS_SENDING_SERVICE_LABELS: Record<SmsSendingService, string> = {
  SNS: 'Amazon SNS',
  EUMS_SMS: 'AWS End User Messaging SMS',
};

export const USER_VERIFICATION_LABELS: Record<UserVerification, string> = {
  preferred: 'Preferred',
  required: 'Required',
};

/** Cognito's default when a pool has no passkey settings. */
export const DEFAULT_USER_VERIFICATION: UserVerification = 'preferred';

/** "US East (N. Virginia)" for the emulator's Region, otherwise the code. */
export function formatRegion(regionCode: string | null): string {
  const code = regionCode ?? DEFAULT_REGION;
  return code === REGION_OPTION.value ? REGION_OPTION.label : code;
}

/** arn:aws:ses:<region>:<account>:identity/<address> */
function sesRegionOf(sourceArn: string | null): string | null {
  return sourceArn?.split(':')[3] ?? null;
}

export interface EmailView {
  provider: string;
  sesRegion: string;
  fromAddress: string;
  senderName: string | null;
  replyToAddress: string | null;
  configurationSet: string | null;
}

export function toEmailView(pool: UserPoolDetail): EmailView {
  const email = pool.emailConfiguration;
  const from = parseFromAddress(email.from, email.sourceArn);
  return {
    provider: EMAIL_PROVIDER_LABELS[email.sendingAccount],
    sesRegion: formatRegion(sesRegionOf(email.sourceArn)),
    fromAddress: from.address ?? COGNITO_DEFAULT_FROM_ADDRESS,
    senderName: from.senderName,
    replyToAddress: email.replyToEmailAddress,
    configurationSet: email.configurationSet,
  };
}

export type PasswordRequirementKey =
  'requireNumbers' | 'requireSymbols' | 'requireUppercase' | 'requireLowercase';

export const PASSWORD_REQUIREMENTS: readonly { key: PasswordRequirementKey; text: string }[] = [
  { key: 'requireNumbers', text: 'Contains at least 1 number' },
  { key: 'requireSymbols', text: 'Contains at least 1 special character' },
  { key: 'requireUppercase', text: 'Contains at least 1 uppercase letter' },
  { key: 'requireLowercase', text: 'Contains at least 1 lowercase letter' },
];

export function passwordRequirements(policy: PasswordPolicy): string[] {
  return PASSWORD_REQUIREMENTS.filter(({ key }) => policy[key]).map(({ text }) => text);
}

export function formatPasswordReuse(policy: PasswordPolicy): string {
  return policy.passwordHistorySize === null
    ? 'Yes'
    : `Prevent reuse of ${policy.passwordHistorySize} previous passwords`;
}

export type RelyingPartyDomain =
  { kind: 'prefix' | 'custom'; host: string } | { kind: 'third-party'; relyingPartyId: string };

/** The domains of the pool itself that passkeys can be bound to, as host names. */
export function ownDomainHosts(pool: UserPoolDetail): {
  prefix: string | null;
  custom: string | null;
} {
  return { prefix: pool.domain ? prefixDomainHost(pool.domain) : null, custom: pool.customDomain };
}

/**
 * Without a relying party ID of its own, a pool's passkeys use its prefix domain. Null when
 * there is neither, so passkeys have no relying party yet.
 */
export function relyingPartyDomain(
  pool: UserPoolDetail,
  mfaConfig: MfaConfigDetail,
): RelyingPartyDomain | null {
  const hosts = ownDomainHosts(pool);
  const relyingPartyId = mfaConfig.webAuthn?.relyingPartyId ?? hosts.prefix ?? hosts.custom ?? null;
  if (!relyingPartyId) return null;
  if (relyingPartyId === hosts.prefix) return { kind: 'prefix', host: relyingPartyId };
  if (relyingPartyId === hosts.custom) return { kind: 'custom', host: relyingPartyId };
  return { kind: 'third-party', relyingPartyId };
}
