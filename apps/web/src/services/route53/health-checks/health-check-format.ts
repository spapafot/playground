import type { HealthCheck, HealthCheckSettings, HealthCheckType } from '../route53-types';

/** The Regions with health checkers, as the console names them. */
export const HEALTH_CHECKER_REGIONS: Readonly<Record<string, string>> = {
  'us-east-1': 'US East (N. Virginia)',
  'us-west-1': 'US West (N. California)',
  'us-west-2': 'US West (Oregon)',
  'ap-northeast-1': 'Asia Pacific (Tokyo)',
  'ap-southeast-1': 'Asia Pacific (Singapore)',
  'ap-southeast-2': 'Asia Pacific (Sydney)',
  'eu-west-1': 'EU (Ireland)',
  'sa-east-1': 'South America (Sao Paulo)',
};

export type HealthCheckResource = 'public' | 'private' | 'calculated' | 'alarm';

const RESOURCE_LABELS: Record<HealthCheckResource, string> = {
  public: 'Public endpoint',
  private: 'Private endpoint',
  calculated: 'Calculated health check',
  alarm: 'CloudWatch alarm',
};

type Resource = Pick<HealthCheckSettings, 'type' | 'isPrivateEndpoint'>;

export function resourceOf({ type, isPrivateEndpoint }: Resource): HealthCheckResource {
  if (type === 'CALCULATED') return 'calculated';
  if (type === 'CLOUDWATCH_METRIC') return 'alarm';
  return isPrivateEndpoint ? 'private' : 'public';
}

export function resourceLabel(check: Resource): string {
  return RESOURCE_LABELS[resourceOf(check)];
}

/** Whether health checkers ask an endpoint, so that they have something to report. */
export function hasEndpoint(check: Resource): boolean {
  const resource = resourceOf(check);
  return resource === 'public' || resource === 'private';
}

export type EndpointProtocol = 'HTTP' | 'HTTPS' | 'TCP';

export function protocolOf(type: HealthCheckType): EndpointProtocol {
  if (type.startsWith('HTTPS')) return 'HTTPS';
  return type.startsWith('HTTP') ? 'HTTP' : 'TCP';
}

export function healthCheckName({ name, id }: Pick<HealthCheck, 'name' | 'id'>): string {
  return name ?? id;
}

type Endpoint = Pick<HealthCheckSettings, 'ipAddress' | 'domainName' | 'port' | 'path'>;

/** "www.example.com:443/images", an IPv6 address in brackets. */
export function endpointText({ ipAddress, domainName, port, path }: Endpoint): string {
  const host = ipAddress?.includes(':') ? `[${ipAddress}]` : (ipAddress ?? domainName ?? '');
  return `${host}${port === null ? '' : `:${port}`}${path ?? ''}`;
}

export function endpointUrl(check: Endpoint & Pick<HealthCheckSettings, 'type'>): string {
  return `${protocolOf(check.type).toLowerCase()}://${endpointText(check)}`;
}

/** What the health check looks at, for the column Details. */
export function healthCheckDetails(check: HealthCheck): string {
  switch (resourceOf(check)) {
    case 'calculated':
      return `${check.healthThreshold ?? 0} of ${check.childHealthCheckIds.length} health checks`;
    case 'alarm':
      return check.alarm?.name ?? '';
    default:
      return endpointUrl(check);
  }
}
