import { createRestStage } from '../apigateway-test-data';
import type { AccountSettings } from '../apigateway-types';
import type { RestDeployment, RestStageDetail } from './rest-stages-types';

export const LOGS_ROLE_ARN = 'arn:aws:iam::000000000000:role/apigateway-logs';

export function createRestStageDetail(overrides: Partial<RestStageDetail> = {}): RestStageDetail {
  return {
    ...createRestStage({ name: overrides.name ?? 'prod' }),
    variables: {},
    tracingEnabled: false,
    clientCertificateId: null,
    webAclArn: null,
    logging: { level: 'OFF', dataTrace: false, detailedMetrics: false },
    throttling: { enabled: true, rateLimit: null, burstLimit: null },
    accessLog: null,
    canary: null,
    ...overrides,
  };
}

export function createDeployment(overrides: Partial<RestDeployment> = {}): RestDeployment {
  return {
    id: 'dep001',
    description: null,
    createdDate: '2026-01-02T10:00:00.000Z',
    stages: [],
    ...overrides,
  };
}

export function createAccount(overrides: Partial<AccountSettings> = {}): AccountSettings {
  return {
    throttling: { burstLimit: 5000, rateLimit: 10000 },
    cloudwatchRoleArn: null,
    features: ['UsagePlans'],
    apiKeyVersion: '4',
    ...overrides,
  };
}
