import type { HealthCheck, HealthCheckSource, HealthStatus } from '../route53-types';

export const CHECK_ID = '11111111-2222-3333-4444-555555555555';
export const CHECK_URL = `/api/route53/health-checks/${CHECK_ID}`;
export const CHECK_PATH = `/route53/health-checks/${CHECK_ID}`;

/** A health check that has a setting of every kind of an endpoint. */
export function healthCheck(change: Partial<HealthCheck> = {}): HealthCheck {
  return {
    id: CHECK_ID,
    name: 'shop',
    version: 3,
    type: 'HTTPS_STR_MATCH',
    isPrivateEndpoint: false,
    healthCheckSourceId: null,
    ipAddress: null,
    domainName: 'www.example.com',
    port: 443,
    path: '/status',
    searchString: 'ready',
    requestInterval: 10,
    failureThreshold: 5,
    measuresLatency: true,
    sendsServerName: false,
    regions: ['us-east-1', 'us-west-2', 'eu-west-1'],
    isInverted: false,
    isDisabled: false,
    childHealthCheckIds: [],
    healthThreshold: null,
    alarm: null,
    insufficientDataStatus: null,
    ...change,
  };
}

const NO_ENDPOINT = {
  domainName: null,
  port: null,
  path: null,
  searchString: null,
  requestInterval: null,
  failureThreshold: null,
  measuresLatency: false,
  regions: [],
} satisfies Partial<HealthCheck>;

export function calculatedCheck(change: Partial<HealthCheck> = {}): HealthCheck {
  return healthCheck({
    ...NO_ENDPOINT,
    id: 'calculated-1',
    name: 'all-shops',
    type: 'CALCULATED',
    childHealthCheckIds: [CHECK_ID, 'other'],
    healthThreshold: 1,
    ...change,
  });
}

export function alarmCheck(change: Partial<HealthCheck> = {}): HealthCheck {
  return healthCheck({
    ...NO_ENDPOINT,
    id: 'alarm-1',
    name: 'errors',
    type: 'CLOUDWATCH_METRIC',
    alarm: { name: 'too-many-errors', region: 'us-east-1' },
    insufficientDataStatus: 'Unhealthy',
    ...change,
  });
}

export function healthStatus(change: Partial<HealthStatus> = {}): HealthStatus {
  return {
    healthCheckId: CHECK_ID,
    isHealthy: true,
    history: [
      { timestamp: '2026-12-29T10:00:00.000Z', value: 0.4 },
      { timestamp: '2026-12-29T10:30:00.000Z', value: 1 },
    ],
    ...change,
  };
}

export function healthCheckSource(change: Partial<HealthCheckSource> = {}): HealthCheckSource {
  return {
    id: 'source-1',
    name: 'inside',
    status: 'CREATE_COMPLETED',
    statusReason: null,
    vpcId: 'vpc-1',
    subnets: [
      { subnetId: 'subnet-a', availabilityZoneId: 'use1-az1', securityGroupIds: ['sg-1'] },
      { subnetId: 'subnet-b', availabilityZoneId: 'use1-az2', securityGroupIds: ['sg-1'] },
    ],
    ...change,
  };
}

interface HealthCheckState {
  checks: HealthCheck[];
  statuses?: HealthStatus[];
  sources?: HealthCheckSource[];
}

/** The reads of the pages. Change `state` to change what the next read answers. */
export function healthCheckRoutes(state: HealthCheckState) {
  return {
    '/api/route53/health-checks': () => ({ body: { healthChecks: state.checks } }),
    '/api/route53/health-check-statuses': () => ({ body: { statuses: state.statuses ?? [] } }),
    '/api/route53/health-check-sources': () => ({
      body: { healthCheckSources: state.sources ?? [] },
    }),
    '/api/cloudwatch/alarms': { body: { alarms: [] } },
    ...Object.fromEntries(
      state.checks.map(({ id }) => [
        `/api/route53/health-checks/${id}`,
        () => ({ body: { healthCheck: state.checks.find((check) => check.id === id) } }),
      ]),
    ),
  };
}
