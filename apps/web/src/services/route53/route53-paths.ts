export const ROUTE53_BASE_PATH = '/route53';

const HOSTED_ZONES = `${ROUTE53_BASE_PATH}/hosted-zones`;

function hostedZone(zoneId: string): string {
  return `${HOSTED_ZONES}/${encodeURIComponent(zoneId)}`;
}

export const route53Paths = {
  hostedZones: HOSTED_ZONES,
  createHostedZone: `${HOSTED_ZONES}/create`,
  hostedZone,
  editHostedZone: (zoneId: string) => `${hostedZone(zoneId)}/edit`,
  createRecord: (zoneId: string) => `${hostedZone(zoneId)}/create-record`,
  importZoneFile: (zoneId: string) => `${hostedZone(zoneId)}/import`,
  testRecord: (zoneId: string) => `${hostedZone(zoneId)}/test-record`,
};
