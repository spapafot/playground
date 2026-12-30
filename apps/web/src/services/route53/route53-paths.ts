export const ROUTE53_BASE_PATH = '/route53';

const HOSTED_ZONES = `${ROUTE53_BASE_PATH}/hosted-zones`;
const HEALTH_CHECKS = `${ROUTE53_BASE_PATH}/health-checks`;

const CIDR_COLLECTIONS = `${ROUTE53_BASE_PATH}/cidr-collections`;

export const HEALTH_CHECKS_TAB_PARAM = 'tab';
export const SOURCES_TAB = 'sources';

function hostedZone(zoneId: string): string {
  return `${HOSTED_ZONES}/${encodeURIComponent(zoneId)}`;
}

/** With one of its tabs open, if one is given. */
function healthCheck(healthCheckId: string, tab?: 'alarms' | 'checkers' | 'tags'): string {
  const path = `${HEALTH_CHECKS}/${encodeURIComponent(healthCheckId)}`;
  return tab ? `${path}?${HEALTH_CHECKS_TAB_PARAM}=${tab}` : path;
}

export const route53Paths = {
  dashboard: `${ROUTE53_BASE_PATH}/dashboard`,
  hostedZones: HOSTED_ZONES,
  createHostedZone: `${HOSTED_ZONES}/create`,
  hostedZone,
  editHostedZone: (zoneId: string) => `${hostedZone(zoneId)}/edit`,
  createRecord: (zoneId: string) => `${hostedZone(zoneId)}/create-record`,
  importZoneFile: (zoneId: string) => `${hostedZone(zoneId)}/import`,
  testRecord: (zoneId: string) => `${hostedZone(zoneId)}/test-record`,
  healthChecks: HEALTH_CHECKS,
  healthCheckSources: `${HEALTH_CHECKS}?${HEALTH_CHECKS_TAB_PARAM}=${SOURCES_TAB}`,
  createHealthCheck: `${HEALTH_CHECKS}/create`,
  healthCheck,
  cidrCollections: CIDR_COLLECTIONS,
  createCidrCollection: `${CIDR_COLLECTIONS}/create`,
  cidrCollection: (collectionId: string) =>
    `${CIDR_COLLECTIONS}/${encodeURIComponent(collectionId)}`,
  editHealthCheck: (healthCheckId: string) => `${healthCheck(healthCheckId)}/edit`,
};
