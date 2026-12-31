import { applicationsApiUrls, TEST_CLIENT_ID } from '../applications/applications-test-data';
import { cognitoApiUrls, createUserPoolDetail } from '../cognito-test-data';
import type { UserPoolDetail } from '../cognito-types';
import type { RiskSettings } from './security-types';

const poolUrl = cognitoApiUrls.userPool();

/** URLs the web calls, with the /api prefix the fetch stub sees. */
export const securityApiUrls = {
  webAcls: '/api/waf/web-acls/options?scope=REGIONAL',
  webAcl: `${poolUrl}/web-acl`,
  threatProtection: `${poolUrl}/threat-protection`,
  riskSettings: `${poolUrl}/risk-settings`,
  clientRiskSettings: `${applicationsApiUrls.appClient(TEST_CLIENT_ID)}/risk-settings`,
  userActivityLogs: `${poolUrl}/user-activity-logs`,
};

export function createRiskSettings(overrides: Partial<RiskSettings> = {}): RiskSettings {
  return {
    compromisedCredentials: null,
    lowRisk: null,
    mediumRisk: null,
    highRisk: null,
    notification: null,
    allowedIpRanges: [],
    blockedIpRanges: [],
    ...overrides,
  };
}

/** The pool detail route, for a user pool on the Plus plan. */
export function plusPoolMock(pool: Partial<UserPoolDetail> = {}) {
  return {
    [cognitoApiUrls.userPool()]: {
      body: { userPool: createUserPoolDetail({ tier: 'PLUS', ...pool }) },
    },
  };
}
