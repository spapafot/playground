import type {
  AlarmIdentifier,
  CloudWatchRegion,
  HealthCheckConfig,
  ResettableElementName,
  UpdateHealthCheckRequest,
} from '@aws-sdk/client-route-53';
import { isDeepStrictEqual } from 'node:util';
import { refusal } from '../route53-errors.js';
import type { HealthCheckSettings } from './health-check-mappers.js';

type SettingsChange = Omit<UpdateHealthCheckRequest, 'HealthCheckId' | 'HealthCheckVersion'>;

/** What UpdateHealthCheck has no parameter for. */
const FIXED_SETTINGS = {
  type: 'type',
  isPrivateEndpoint: 'visibility of the endpoint',
  requestInterval: 'request interval',
  measuresLatency: 'setting for latency graphs',
} as const satisfies Partial<Record<keyof HealthCheckSettings, string>>;

function toAlarmIdentifier(alarm: HealthCheckSettings['alarm']): AlarmIdentifier | undefined {
  return alarm ? { Name: alarm.name, Region: alarm.region as CloudWatchRegion } : undefined;
}

function isHttps(type: HealthCheckSettings['type']): boolean {
  return type === 'HTTPS' || type === 'HTTPS_STR_MATCH';
}

/** Only what the type of the health check has: Route 53 refuses the settings of another one. */
export function toHealthCheckConfig(settings: HealthCheckSettings): HealthCheckConfig {
  const common = {
    Type: settings.type,
    Inverted: settings.isInverted,
    Disabled: settings.isDisabled,
  };
  if (settings.type === 'CALCULATED') {
    return {
      ...common,
      ChildHealthChecks: settings.childHealthCheckIds,
      HealthThreshold: settings.healthThreshold ?? settings.childHealthCheckIds.length,
    };
  }
  if (settings.type === 'CLOUDWATCH_METRIC') {
    return {
      ...common,
      AlarmIdentifier: toAlarmIdentifier(settings.alarm),
      InsufficientDataHealthStatus: settings.insufficientDataStatus ?? undefined,
    };
  }
  return {
    ...common,
    IPAddress: settings.ipAddress ?? undefined,
    FullyQualifiedDomainName: settings.domainName ?? undefined,
    Port: settings.port ?? undefined,
    ResourcePath: settings.path ?? undefined,
    SearchString: settings.searchString ?? undefined,
    RequestInterval: settings.requestInterval ?? undefined,
    FailureThreshold: settings.failureThreshold ?? undefined,
    EnableSNI: isHttps(settings.type) ? settings.sendsServerName : undefined,
    ...(settings.isPrivateEndpoint
      ? {
          EndpointType: 'PRIVATE' as const,
          HealthCheckSourceId: settings.healthCheckSourceId ?? undefined,
        }
      : {
          MeasureLatency: settings.measuresLatency,
          Regions: settings.regions.length > 0 ? settings.regions : undefined,
        }),
  };
}

/** The parameters for what differs. An emptied setting has to be reset by its name. */
export function toSettingsChange(
  current: HealthCheckSettings,
  next: HealthCheckSettings,
): SettingsChange {
  const isChanged = (field: keyof HealthCheckSettings) =>
    !isDeepStrictEqual(current[field], next[field]);
  for (const field of Object.keys(FIXED_SETTINGS) as Array<keyof typeof FIXED_SETTINGS>) {
    if (isChanged(field)) {
      throw refusal(`The ${FIXED_SETTINGS[field]} of a health check can't be changed.`);
    }
  }
  if (isChanged('ipAddress') && (current.ipAddress === null || next.ipAddress === null)) {
    throw refusal(
      'A health check keeps the way that its endpoint is specified: by IP address or by domain name.',
    );
  }
  const resets: ResettableElementName[] = [];
  function changed<Value>(
    field: keyof HealthCheckSettings,
    value: Value | null | undefined,
    resetName?: ResettableElementName,
  ): Value | undefined {
    if (!isChanged(field)) return undefined;
    const isEmpty =
      value === null || value === undefined || (Array.isArray(value) && !value.length);
    if (!isEmpty) return value;
    if (resetName) resets.push(resetName);
    return undefined;
  }
  const change: SettingsChange = {
    IPAddress: changed('ipAddress', next.ipAddress),
    FullyQualifiedDomainName: changed('domainName', next.domainName, 'FullyQualifiedDomainName'),
    Port: changed('port', next.port),
    ResourcePath: changed('path', next.path, 'ResourcePath'),
    SearchString: changed('searchString', next.searchString),
    FailureThreshold: changed('failureThreshold', next.failureThreshold),
    EnableSNI: changed('sendsServerName', next.sendsServerName),
    Regions: changed('regions', next.regions, 'Regions'),
    Inverted: changed('isInverted', next.isInverted),
    Disabled: changed('isDisabled', next.isDisabled),
    ChildHealthChecks: changed(
      'childHealthCheckIds',
      next.childHealthCheckIds,
      'ChildHealthChecks',
    ),
    HealthThreshold: changed('healthThreshold', next.healthThreshold),
    AlarmIdentifier: changed('alarm', toAlarmIdentifier(next.alarm)),
    InsufficientDataHealthStatus: changed('insufficientDataStatus', next.insufficientDataStatus),
    HealthCheckSourceId: changed('healthCheckSourceId', next.healthCheckSourceId),
  };
  return resets.length > 0 ? { ...change, ResetElements: resets } : change;
}

export function isEmptyChange(change: SettingsChange): boolean {
  return Object.values(change).every((value) => value === undefined);
}
