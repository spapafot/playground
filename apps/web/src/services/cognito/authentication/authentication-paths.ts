import { cognitoPaths, type PoolSection } from '../cognito-paths';

/**
 * Each container's Edit opens a full page below its section, as the console's edit links do
 * (.../security/aws-waf/edit/acl). The segment after the section, by page.
 */
export const AUTHENTICATION_EDIT_PAGES = {
  email: { section: 'authenticationMethods', segment: 'edit/email' },
  sms: { section: 'authenticationMethods', segment: 'edit/sms' },
  passwordPolicy: { section: 'authenticationMethods', segment: 'edit/password-policy' },
  passkey: { section: 'authenticationMethods', segment: 'edit/passkey' },
  choiceBasedSignIn: { section: 'signIn', segment: 'edit/choice-based-sign-in' },
  mfa: { section: 'signIn', segment: 'edit/mfa' },
  deviceTracking: { section: 'signIn', segment: 'edit/device-tracking' },
  sessionTracking: { section: 'signIn', segment: 'edit/session-tracking' },
  accountRecovery: { section: 'signIn', segment: 'edit/user-account-recovery' },
  acr: { section: 'signIn', segment: 'edit/acr-configuration' },
  attributeVerification: { section: 'signUp', segment: 'edit/attribute-verification' },
  customAttributes: { section: 'signUp', segment: 'custom-attributes/create' },
  selfRegistration: { section: 'signUp', segment: 'edit/self-service-sign-up' },
  verificationMessage: { section: 'messageTemplates', segment: 'edit/verification-message' },
  invitationMessage: { section: 'messageTemplates', segment: 'edit/invitation-message' },
  mfaMessage: { section: 'messageTemplates', segment: 'edit/mfa-message' },
} as const satisfies Record<string, { section: PoolSection; segment: string }>;

export type AuthenticationEditPage = keyof typeof AUTHENTICATION_EDIT_PAGES;

export const authenticationPaths = {
  editPattern: (page: AuthenticationEditPage): string => {
    const { section, segment } = AUTHENTICATION_EDIT_PAGES[page];
    return `${cognitoPaths.sectionPattern(section)}/${segment}`;
  },
  edit: (poolId: string, page: AuthenticationEditPage): string => {
    const { section, segment } = AUTHENTICATION_EDIT_PAGES[page];
    return `${cognitoPaths.section(poolId, section)}/${segment}`;
  },
};
