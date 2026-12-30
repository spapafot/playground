import type {
  HealthCheck,
  HealthCheckConfig,
  HealthCheckRegion,
  HealthCheckType,
  InsufficientDataHealthStatus,
} from '@aws-sdk/client-route-53';

const NAME_TAG = 'Name';

/** The settings of a health check, null for one that its type doesn't have. */
export interface HealthCheckSettings {
  type: HealthCheckType;
  isPrivateEndpoint: boolean;
  healthCheckSourceId: string | null;
  ipAddress: string | null;
  domainName: string | null;
  port: number | null;
  path: string | null;
  searchString: string | null;
  requestInterval: number | null;
  failureThreshold: number | null;
  measuresLatency: boolean;
  sendsServerName: boolean;
  /** Empty for the Regions that Route 53 chooses. */
  regions: HealthCheckRegion[];
  isInverted: boolean;
  isDisabled: boolean;
  childHealthCheckIds: string[];
  healthThreshold: number | null;
  alarm: { name: string; region: string } | null;
  insufficientDataStatus: InsufficientDataHealthStatus | null;
}

export interface HealthCheckDto extends HealthCheckSettings {
  id: string;
  /** From the tag "Name", as the console shows it. */
  name: string | null;
  version: number;
}

function toSettings(config: HealthCheckConfig): HealthCheckSettings {
  return {
    type: config.Type as HealthCheckType,
    isPrivateEndpoint: config.EndpointType === 'PRIVATE',
    healthCheckSourceId: config.HealthCheckSourceId ?? null,
    ipAddress: config.IPAddress ?? null,
    domainName: config.FullyQualifiedDomainName ?? null,
    port: config.Port ?? null,
    path: config.ResourcePath || null,
    searchString: config.SearchString ?? null,
    requestInterval: config.RequestInterval ?? null,
    failureThreshold: config.FailureThreshold ?? null,
    measuresLatency: config.MeasureLatency ?? false,
    sendsServerName: config.EnableSNI ?? false,
    regions: config.Regions ?? [],
    isInverted: config.Inverted ?? false,
    isDisabled: config.Disabled ?? false,
    childHealthCheckIds: config.ChildHealthChecks ?? [],
    healthThreshold: config.HealthThreshold ?? null,
    alarm: config.AlarmIdentifier
      ? {
          name: config.AlarmIdentifier.Name ?? '',
          region: config.AlarmIdentifier.Region ?? '',
        }
      : null,
    insufficientDataStatus: config.InsufficientDataHealthStatus ?? null,
  };
}

export function toHealthCheck(
  check: HealthCheck,
  tags: Readonly<Record<string, string>> | undefined,
): HealthCheckDto {
  return {
    id: check.Id ?? '',
    name: tags?.[NAME_TAG] || null,
    version: check.HealthCheckVersion ?? 0,
    ...toSettings(check.HealthCheckConfig as HealthCheckConfig),
  };
}
