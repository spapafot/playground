import { errorsOfChanges, keepStored, reapplyFields } from '../../../utils/edited-form';
import { type TagDraft, toTagMap } from '../../../utils/tags';
import { isIpAddress } from '../records/ip-address';
import type {
  CreateHealthCheckInput,
  HealthCheck,
  HealthCheckSettings,
  HealthCheckType,
  InsufficientDataStatus,
  NamedHealthCheckSettings,
} from '../route53-types';
import {
  type EndpointProtocol,
  endpointText,
  type HealthCheckResource,
  protocolOf,
  resourceOf,
} from './health-check-format';

const NAME_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;
const MAX_PORT = 65_535;
const MAX_PATH_LENGTH = 255;
const MAX_SEARCH_STRING_LENGTH = 255;
const MAX_FAILURE_THRESHOLD = 10;
const MAX_HEALTH_THRESHOLD = 256;
const MIN_REGIONS = 3;
const DEFAULT_PORTS: Record<EndpointProtocol, number | null> = { HTTP: 80, HTTPS: 443, TCP: null };
const WHOLE_NUMBER = /^\d+$/;

export interface HealthCheckValues {
  name: string;
  /** null until the user chose one. */
  resource: HealthCheckResource | null;
  sourceId: string | null;
  endpointBy: 'ip' | 'domain';
  protocol: EndpointProtocol;
  /** Address or name with port and path, as one text. */
  endpoint: string;
  /** For an endpoint by IP address: the Host header. */
  hostName: string;
  requestInterval: number;
  failureThreshold: string;
  matchesString: boolean;
  searchString: string;
  measuresLatency: boolean;
  isInverted: boolean;
  isDisabled: boolean;
  sendsServerName: boolean;
  /** Empty for all Regions. */
  regions: string[];
  childIds: string[];
  healthyWhen: 'all' | 'minimum';
  minimum: string;
  alarmName: string | null;
  alarmRegion: string;
  insufficientDataStatus: InsufficientDataStatus;
  tags: TagDraft[];
}

export type HealthCheckErrors = Partial<Record<keyof HealthCheckValues, string>>;

export const START_VALUES: HealthCheckValues = {
  name: '',
  resource: null,
  sourceId: null,
  endpointBy: 'ip',
  protocol: 'HTTP',
  endpoint: '',
  hostName: '',
  requestInterval: 30,
  failureThreshold: '3',
  matchesString: false,
  searchString: '',
  measuresLatency: false,
  isInverted: false,
  isDisabled: false,
  sendsServerName: true,
  regions: [],
  childIds: [],
  healthyWhen: 'all',
  minimum: '1',
  alarmName: null,
  alarmRegion: 'us-east-1',
  insufficientDataStatus: 'LastKnownStatus',
  tags: [],
};

interface Endpoint {
  host: string;
  port: number | null;
  path: string | null;
}

/** Reads "192.0.2.44:80/path", "[2001:db8:1234::1]:80/path" or "www.example.com:443/images". */
export function parseEndpoint(text: string, by: HealthCheckValues['endpointBy']): Endpoint | null {
  const endpoint = text.trim();
  if (by === 'ip' && isIpAddress(endpoint)) return { host: endpoint, port: null, path: null };
  const parts = /^(?:\[([^\]\s]+)\]|([^:/\s]+))(?::(\d+))?(\/\S*)?$/.exec(endpoint);
  if (!parts) return null;
  const [, bracketed, plain, port, path] = parts;
  const host = bracketed ?? plain ?? '';
  if (by === 'ip' ? !isIpAddress(host) : bracketed !== undefined) return null;
  return { host, port: port === undefined ? null : Number(port), path: path ?? null };
}

function hasEndpointFields({ resource }: Pick<HealthCheckValues, 'resource'>): boolean {
  return resource === 'public' || resource === 'private';
}

function validateEndpoint({ endpoint, endpointBy, protocol }: HealthCheckValues): string | null {
  const parsed = parseEndpoint(endpoint, endpointBy);
  if (!parsed) {
    return endpointBy === 'ip'
      ? 'Enter an IP address, with a port and a path if needed. Put an IPv6 address in brackets.'
      : 'Enter a domain name, with a port and a path if needed, such as www.example.com:443/images.';
  }
  const { port, path } = parsed;
  if (protocol === 'TCP' && port === null) return 'Enter the port that the TCP connection goes to.';
  if (protocol === 'TCP' && path !== null) return 'A TCP health check has no path.';
  if (port !== null && (port < 1 || port > MAX_PORT)) return `Enter a port from 1 to ${MAX_PORT}.`;
  if (path !== null && path.length > MAX_PATH_LENGTH) {
    return `The path can have up to ${MAX_PATH_LENGTH} characters.`;
  }
  return null;
}

function isWholeNumber(text: string, fewest: number, most: number): boolean {
  return WHOLE_NUMBER.test(text) && Number(text) >= fewest && Number(text) <= most;
}

function findErrors(values: HealthCheckValues): HealthCheckErrors {
  const errors: HealthCheckErrors = {};
  if (values.name && !NAME_PATTERN.test(values.name)) {
    errors.name = 'Enter up to 256 letters, numbers, hyphens and underscores.';
  }
  if (values.resource === null) errors.resource = 'Choose a resource.';
  if (values.resource === 'calculated') {
    if (values.childIds.length === 0) errors.childIds = 'Choose at least one health check.';
    if (
      values.healthyWhen === 'minimum' &&
      !isWholeNumber(values.minimum, 0, MAX_HEALTH_THRESHOLD)
    ) {
      errors.minimum = `Enter a whole number from 0 to ${MAX_HEALTH_THRESHOLD}.`;
    }
  }
  if (values.resource === 'alarm' && !values.alarmName) errors.alarmName = 'Choose an alarm.';
  if (!hasEndpointFields(values)) return errors;

  if (values.resource === 'private' && !values.sourceId) {
    errors.sourceId = 'Choose a health check source.';
  }
  const endpointError = validateEndpoint(values);
  if (endpointError) errors.endpoint = endpointError;
  if (!isWholeNumber(values.failureThreshold, 1, MAX_FAILURE_THRESHOLD)) {
    errors.failureThreshold = `Enter a whole number from 1 to ${MAX_FAILURE_THRESHOLD}.`;
  }
  if (values.matchesString && values.protocol !== 'TCP') {
    if (!values.searchString) errors.searchString = 'Enter the text to search for.';
    if (values.searchString.length > MAX_SEARCH_STRING_LENGTH) {
      errors.searchString = `The search string can have up to ${MAX_SEARCH_STRING_LENGTH} characters.`;
    }
  }
  if (values.regions.length > 0 && values.regions.length < MIN_REGIONS) {
    errors.regions = `Choose at least ${MIN_REGIONS} Regions, or none for all of them.`;
  }
  return errors;
}

/** `opened` are the values that an edit form was opened with: what the user left alone can stay. */
export function validateHealthCheck(
  values: HealthCheckValues,
  opened?: HealthCheckValues,
): HealthCheckErrors {
  return errorsOfChanges(findErrors(values), values, opened, {
    minimum: ['minimum', 'healthyWhen'],
  });
}

export function toHealthCheckValues(check: HealthCheck): HealthCheckValues {
  const isByIp = check.ipAddress !== null;
  const childCount = check.childHealthCheckIds.length;
  return {
    ...START_VALUES,
    name: check.name ?? '',
    resource: resourceOf(check),
    sourceId: check.healthCheckSourceId,
    endpointBy: isByIp ? 'ip' : 'domain',
    protocol: protocolOf(check.type),
    endpoint: endpointText(check),
    hostName: isByIp ? (check.domainName ?? '') : '',
    requestInterval: check.requestInterval ?? START_VALUES.requestInterval,
    failureThreshold: String(check.failureThreshold ?? START_VALUES.failureThreshold),
    matchesString: check.searchString !== null,
    searchString: check.searchString ?? '',
    measuresLatency: check.measuresLatency,
    isInverted: check.isInverted,
    isDisabled: check.isDisabled,
    sendsServerName: check.sendsServerName,
    regions: check.regions,
    childIds: check.childHealthCheckIds,
    healthyWhen: check.healthThreshold === childCount ? 'all' : 'minimum',
    minimum: String(check.healthThreshold ?? START_VALUES.minimum),
    alarmName: check.alarm?.name ?? null,
    alarmRegion: check.alarm?.region ?? START_VALUES.alarmRegion,
    insufficientDataStatus: check.insufficientDataStatus ?? START_VALUES.insufficientDataStatus,
  };
}

function toType({ resource, protocol, matchesString }: HealthCheckValues): HealthCheckType {
  if (resource === 'calculated') return 'CALCULATED';
  if (resource === 'alarm') return 'CLOUDWATCH_METRIC';
  if (protocol === 'TCP') return 'TCP';
  return matchesString ? `${protocol}_STR_MATCH` : protocol;
}

type EndpointSettings = Pick<HealthCheckSettings, 'ipAddress' | 'domainName' | 'port' | 'path'>;

/** `stored` is the health check that the form shows: a text that the user left alone stays so. */
function toEndpoint(values: HealthCheckValues, stored?: HealthCheck): EndpointSettings {
  const isByIp = values.endpointBy === 'ip';
  const hostName = (values.protocol !== 'TCP' && values.hostName.trim()) || null;
  if (stored && values.endpoint === endpointText(stored)) {
    const { ipAddress, domainName, port, path } = stored;
    return { ipAddress, domainName: isByIp ? hostName : domainName, port, path };
  }
  const parsed = parseEndpoint(values.endpoint, values.endpointBy);
  const host = parsed?.host ?? null;
  return {
    ipAddress: isByIp ? host : null,
    domainName: isByIp ? hostName : host,
    port: parsed?.port ?? DEFAULT_PORTS[values.protocol],
    path: parsed?.path ?? null,
  };
}

const NO_SETTINGS: Omit<HealthCheckSettings, 'type' | 'isInverted' | 'isDisabled'> = {
  isPrivateEndpoint: false,
  healthCheckSourceId: null,
  ipAddress: null,
  domainName: null,
  port: null,
  path: null,
  searchString: null,
  requestInterval: null,
  failureThreshold: null,
  measuresLatency: false,
  sendsServerName: false,
  regions: [],
  childHealthCheckIds: [],
  healthThreshold: null,
  alarm: null,
  insufficientDataStatus: null,
};

export function toHealthCheckSettings(
  values: HealthCheckValues,
  stored?: HealthCheck,
): HealthCheckSettings {
  const { resource } = values;
  const type = toType(values);
  const common = {
    ...NO_SETTINGS,
    type,
    isInverted: values.isInverted,
    isDisabled: values.isDisabled,
  };
  if (resource === 'calculated') {
    return {
      ...common,
      childHealthCheckIds: values.childIds,
      healthThreshold:
        values.healthyWhen === 'all' ? values.childIds.length : Number(values.minimum),
    };
  }
  if (resource === 'alarm') {
    return {
      ...common,
      alarm: { name: values.alarmName ?? '', region: values.alarmRegion },
      insufficientDataStatus: values.insufficientDataStatus,
    };
  }
  const isPrivate = resource === 'private';
  return {
    ...common,
    ...toEndpoint(values, stored),
    isPrivateEndpoint: isPrivate,
    healthCheckSourceId: isPrivate ? values.sourceId : null,
    searchString: type.endsWith('_STR_MATCH') ? values.searchString : null,
    requestInterval: values.requestInterval,
    failureThreshold: Number(values.failureThreshold),
    measuresLatency: !isPrivate && values.measuresLatency,
    sendsServerName: values.protocol === 'HTTPS' && values.sendsServerName,
    regions: isPrivate ? [] : values.regions,
  };
}

const IDENTITY_FIELDS: readonly string[] = ['id', 'name', 'version'];

function settingsOf(check: HealthCheck): HealthCheckSettings {
  const settings: HealthCheckSettings = check;
  return Object.fromEntries(
    Object.entries(settings).filter(([field]) => !IDENTITY_FIELDS.includes(field)),
  ) as unknown as HealthCheckSettings;
}

/** What an edit form saves: every setting as it is stored, but those that the user changed. */
export function toHealthCheckEdit(
  stored: HealthCheck,
  opened: HealthCheckValues,
  values: HealthCheckValues,
): { edited: NamedHealthCheckSettings; loaded: NamedHealthCheckSettings } {
  const loaded = { name: stored.name, settings: settingsOf(stored) };
  const [before, after] = [opened, values].map((shown) => ({
    name: shown.name || null,
    settings: toHealthCheckSettings(shown, stored),
  })) as [NamedHealthCheckSettings, NamedHealthCheckSettings];
  return { edited: keepStored<NamedHealthCheckSettings>(loaded, before, after), loaded };
}

export function toCreateHealthCheckInput(values: HealthCheckValues): CreateHealthCheckInput {
  const { name } = values;
  const settings = toHealthCheckSettings(values);
  return {
    // Only the form of an endpoint has the two switches
    settings: hasEndpointFields(values)
      ? settings
      : { ...settings, isInverted: false, isDisabled: false },
    tags: { ...toTagMap(values.tags), ...(name && { Name: name }) },
  };
}

/** Puts the user's changes of an edit form into the state that the health check has now. */
export function reapplyHealthCheck(
  opened: HealthCheckValues,
  current: HealthCheckValues,
  reopened: HealthCheckValues,
): HealthCheckValues {
  return reapplyFields(opened, current, reopened, [
    ['endpoint', 'hostName'],
    ['childIds', 'healthyWhen', 'minimum'],
  ]);
}
