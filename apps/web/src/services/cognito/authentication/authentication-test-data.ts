import { cognitoApiUrls, createUserPoolDetail, TEST_POOL_ID } from '../cognito-test-data';
import type { SmsConfiguration, UserPoolDetail } from '../cognito-types';
import type { AuthenticationEditPage } from './authentication-paths';
import { authenticationPaths } from './authentication-paths';
import type { MfaConfigDetail } from './authentication-types';

export const TEST_SMS_ROLE_ARN = 'arn:aws:iam::000000000000:role/lc-cog-auth-sms';

/** URLs the web calls, with the /api prefix the fetch stub sees. */
export const authenticationApiUrls = {
  mfaConfig: (poolId: string = TEST_POOL_ID) => `${cognitoApiUrls.userPool(poolId)}/mfa-config`,
  setting: (part: string, poolId: string = TEST_POOL_ID) =>
    `${cognitoApiUrls.userPool(poolId)}/${part}`,
  iamRoles: '/api/iam/roles',
};

export function editPagePath(page: AuthenticationEditPage): string {
  return authenticationPaths.edit(TEST_POOL_ID, page);
}

export function sectionPath(segment: string): string {
  return `/cognito/user-pools/${TEST_POOL_ID}/${segment}`;
}

export function createMfaConfig(overrides: Partial<MfaConfigDetail> = {}): MfaConfigDetail {
  return {
    mfaConfiguration: 'OFF',
    authenticatorAppsEnabled: false,
    smsEnabled: false,
    smsAuthenticationMessage: null,
    emailEnabled: false,
    emailMessage: null,
    emailSubject: null,
    webAuthn: null,
    ...overrides,
  };
}

export function createSmsConfiguration(
  overrides: Partial<SmsConfiguration> = {},
): SmsConfiguration {
  return {
    sendingService: 'SNS',
    roleArn: TEST_SMS_ROLE_ARN,
    externalId: 'lc-ext',
    snsRegion: 'us-east-1',
    originationIdentity: null,
    configurationSet: null,
    indiaEntityId: null,
    indiaTemplateId: null,
    ...overrides,
  };
}

/** The pool detail, MFA and session tracking routes every page of the area reads. */
export function poolMocks(
  pool: Partial<UserPoolDetail> = {},
  mfaConfig: Partial<MfaConfigDetail> = {},
) {
  return {
    [cognitoApiUrls.userPool()]: { body: { userPool: createUserPoolDetail(pool) } },
    [authenticationApiUrls.mfaConfig()]: { body: { mfaConfig: createMfaConfig(mfaConfig) } },
    [authenticationApiUrls.setting('session-tracking')]: {
      body: { sessionTracking: { isEnabled: false, maxSessionsPerUser: 20 } },
    },
  };
}

/** A PUT (or POST) of one setting that answers 204. */
export function saveMock(part: string, method: 'PUT' | 'POST' = 'PUT') {
  return { [`${method} ${authenticationApiUrls.setting(part)}`]: { status: 204 } };
}
