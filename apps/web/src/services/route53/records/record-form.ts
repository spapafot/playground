import { isSameValue } from '../../../utils/changed-fields';
import { type FieldTexts, reapplyFields } from '../../../utils/edited-form';
import type {
  AliasTarget,
  AzAffinityLocationType,
  DnsRecord,
  HostedZone,
  NewRecord,
  RecordInput,
  RecordRouting,
  RecordType,
  RoutingPolicy,
} from '../route53-types';
import { type AliasEndpoint, endpointOf } from './alias-endpoints';
import { recordKey, toFullName, toSubdomain } from './record-names';
import { checkValues, readValues } from './record-values';

const DEFAULT_TTL_SECONDS = 300;
export const MAX_TTL_SECONDS = 2_147_483_647;
const MAX_WEIGHT = 255;
const MAX_BIAS = 99;
const MAX_RECORD_ID_LENGTH = 128;
/** What Route 53 takes: up to two decimals, but none after 90 and 180. */
const LATITUDE_PATTERN = /^[-+]?(90|[0-8]?\d(\.\d{0,2})?)$/;
const LONGITUDE_PATTERN = /^[-+]?(180|(1[0-7]|\d)?\d(\.\d{0,2})?)$/;

export type GeoproximityLocationType = 'region' | 'local-zone' | 'coordinates';

/** The fields of a record as the user sees them. Those of other policies keep what they had. */
export interface RecordFormValues {
  /** What stands before the name of the zone. Empty for the zone's own name. */
  subdomain: string;
  type: RecordType;
  isAlias: boolean;
  /** One value for each line. */
  valueText: string;
  ttl: string;
  aliasEndpoint: AliasEndpoint | null;
  aliasTarget: Pick<AliasTarget, 'hostedZoneId' | 'dnsName'> | null;
  evaluateTargetHealth: boolean;
  /** What a distribution turned off, to have it back with the next target. Null without one. */
  healthBeforeDistribution: boolean | null;
  policy: RoutingPolicy;
  weight: string;
  latencyRegion: string | null;
  failoverRole: 'PRIMARY' | 'SECONDARY' | null;
  geolocation: Omit<Extract<RecordRouting, { policy: 'geolocation' }>, 'policy'> | null;
  geoproximityType: GeoproximityLocationType;
  geoproximityRegion: string | null;
  localZoneGroup: string | null;
  latitude: string;
  longitude: string;
  bias: string;
  cidrLocation: Omit<Extract<RecordRouting, { policy: 'ip-based' }>, 'policy'> | null;
  azLocationType: AzAffinityLocationType;
  azLocationId: string | null;
  healthCheckId: string | null;
  recordId: string;
  isProtected: boolean;
}

export type RecordFormErrors = Partial<Record<keyof RecordFormValues, string>>;

export const NEW_RECORD: RecordFormValues = {
  subdomain: '',
  type: 'A',
  isAlias: false,
  valueText: '',
  ttl: String(DEFAULT_TTL_SECONDS),
  aliasEndpoint: null,
  aliasTarget: null,
  evaluateTargetHealth: false,
  healthBeforeDistribution: null,
  policy: 'simple',
  weight: '',
  latencyRegion: null,
  failoverRole: null,
  geolocation: null,
  geoproximityType: 'region',
  geoproximityRegion: null,
  localZoneGroup: null,
  latitude: '',
  longitude: '',
  bias: '0',
  cidrLocation: null,
  azLocationType: 'Global',
  azLocationId: null,
  healthCheckId: null,
  recordId: '',
  isProtected: false,
};

const ROUTING_FIELDS = [
  'policy',
  'weight',
  'latencyRegion',
  'failoverRole',
  'geolocation',
  'geoproximityType',
  'geoproximityRegion',
  'localZoneGroup',
  'latitude',
  'longitude',
  'bias',
  'cidrLocation',
  'azLocationType',
  'azLocationId',
] as const satisfies readonly (keyof RecordFormValues)[];
const ALIAS_FIELDS = [
  'isAlias',
  'aliasEndpoint',
  'aliasTarget',
  'evaluateTargetHealth',
] as const satisfies readonly (keyof RecordFormValues)[];

/**
 * Route 53 can't evaluate the health of a distribution, so the choice of one turns that off, and
 * the choice of another kind of target brings back what it was.
 */
export function chooseAliasEndpoint(
  values: RecordFormValues,
  aliasEndpoint: AliasEndpoint,
): Partial<RecordFormValues> {
  const isDistribution = aliasEndpoint === 'cloudfront-distribution';
  const previous = values.healthBeforeDistribution ?? values.evaluateTargetHealth;
  return {
    aliasEndpoint,
    aliasTarget: null,
    evaluateTargetHealth: !isDistribution && previous,
    healthBeforeDistribution: isDistribution ? previous : null,
  };
}

function routingValues(routing: RecordRouting): Partial<RecordFormValues> {
  switch (routing.policy) {
    case 'simple':
    case 'multivalue':
      return {};
    case 'weighted':
      return { weight: String(routing.weight) };
    case 'latency':
      return { latencyRegion: routing.region };
    case 'failover':
      return { failoverRole: routing.role };
    case 'geolocation': {
      const { continentCode, countryCode, subdivisionCode } = routing;
      return { geolocation: { continentCode, countryCode, subdivisionCode } };
    }
    case 'geoproximity':
      return {
        geoproximityType: routing.coordinates
          ? 'coordinates'
          : routing.localZoneGroup
            ? 'local-zone'
            : 'region',
        geoproximityRegion: routing.awsRegion,
        localZoneGroup: routing.localZoneGroup,
        latitude: routing.coordinates?.latitude ?? '',
        longitude: routing.coordinates?.longitude ?? '',
        bias: String(routing.bias),
      };
    case 'ip-based': {
      const { collectionId, locationName } = routing;
      return { cidrLocation: { collectionId, locationName } };
    }
    case 'az-affinity':
      return { azLocationType: routing.locationType, azLocationId: routing.locationId };
  }
}

export function toFormValues(record: DnsRecord, zone: HostedZone): RecordFormValues {
  return {
    ...NEW_RECORD,
    subdomain: toSubdomain(record.name, zone),
    type: record.type,
    isAlias: record.alias !== null,
    valueText: record.values.join('\n'),
    ttl: record.ttl === null ? NEW_RECORD.ttl : String(record.ttl),
    aliasEndpoint: record.alias && endpointOf(record.alias, zone),
    aliasTarget: record.alias && {
      hostedZoneId: record.alias.hostedZoneId,
      dnsName: record.alias.dnsName,
    },
    evaluateTargetHealth: record.alias?.evaluateTargetHealth ?? NEW_RECORD.evaluateTargetHealth,
    policy: record.routing.policy,
    ...routingValues(record.routing),
    healthCheckId: record.healthCheckId,
    recordId: record.setIdentifier ?? '',
  };
}

function toRouting(values: RecordFormValues): RecordRouting {
  switch (values.policy) {
    case 'simple':
    case 'multivalue':
      return { policy: values.policy };
    case 'weighted':
      return { policy: 'weighted', weight: Number(values.weight) };
    case 'latency':
      return { policy: 'latency', region: values.latencyRegion ?? '' };
    case 'failover':
      return { policy: 'failover', role: values.failoverRole ?? 'PRIMARY' };
    case 'geolocation':
      return {
        policy: 'geolocation',
        ...(values.geolocation ?? {
          continentCode: null,
          countryCode: null,
          subdivisionCode: null,
        }),
      };
    case 'geoproximity': {
      const { geoproximityType: type } = values;
      return {
        policy: 'geoproximity',
        awsRegion: type === 'region' ? values.geoproximityRegion : null,
        localZoneGroup: type === 'local-zone' ? values.localZoneGroup : null,
        coordinates:
          type === 'coordinates'
            ? { latitude: values.latitude.trim(), longitude: values.longitude.trim() }
            : null,
        bias: Number(values.bias),
      };
    }
    case 'ip-based':
      return {
        policy: 'ip-based',
        ...(values.cidrLocation ?? { collectionId: '', locationName: '' }),
      };
    case 'az-affinity':
      return {
        policy: 'az-affinity',
        locationType: values.azLocationType,
        locationId: values.azLocationType === 'Global' ? null : values.azLocationId,
      };
  }
}

/** The record that an edit form was opened with. */
export interface OpenedRecord {
  record: DnsRecord;
  values: RecordFormValues;
}

/**
 * The record of a form. An edit takes everything that the user left alone from the record as it
 * is stored, so no value changes only because the form wrote it in its own way.
 */
export function toRecordInput(
  values: RecordFormValues,
  zone: HostedZone,
  opened?: OpenedRecord,
): RecordInput {
  const stored = (...fields: readonly (keyof RecordFormValues)[]): DnsRecord | undefined =>
    opened && fields.every((field) => isSameValue(values[field], opened.values[field]))
      ? opened.record
      : undefined;
  const { isAlias, aliasTarget } = values;
  const plain = stored('isAlias', 'valueText');
  const time = stored('isAlias', 'ttl');
  return {
    name: stored('subdomain')?.name ?? toFullName(values.subdomain, zone),
    type: values.type,
    setIdentifier:
      values.policy === 'simple'
        ? null
        : (stored('policy', 'recordId')?.setIdentifier ?? values.recordId.trim()),
    ttl: isAlias ? null : time ? time.ttl : Number(values.ttl),
    values: isAlias ? [] : (plain?.values ?? readValues(values.valueText, opened?.record.values)),
    alias:
      isAlias && aliasTarget
        ? (stored(...ALIAS_FIELDS)?.alias ?? {
            ...aliasTarget,
            evaluateTargetHealth: values.evaluateTargetHealth,
          })
        : null,
    routing: stored(...ROUTING_FIELDS)?.routing ?? toRouting(values),
    healthCheckId: values.policy === 'simple' && !stored('policy') ? null : values.healthCheckId,
  };
}

export function toNewRecord(values: RecordFormValues, zone: HostedZone): NewRecord {
  return { ...toRecordInput(values, zone), isProtected: values.isProtected };
}

function isInteger(text: string, minimum: number, maximum: number): boolean {
  return /^-?\d+$/.test(text.trim()) && Number(text) >= minimum && Number(text) <= maximum;
}

function checkRouting(values: RecordFormValues): RecordFormErrors {
  switch (values.policy) {
    case 'simple':
    case 'multivalue':
      return {};
    case 'weighted':
      return isInteger(values.weight, 0, MAX_WEIGHT)
        ? {}
        : { weight: `Enter a whole number between 0 and ${MAX_WEIGHT}.` };
    case 'latency':
      return values.latencyRegion ? {} : { latencyRegion: 'Choose a Region.' };
    case 'failover':
      return values.failoverRole ? {} : { failoverRole: 'Choose a failover record type.' };
    case 'geolocation':
      return values.geolocation ? {} : { geolocation: 'Choose a location.' };
    case 'geoproximity':
      return {
        ...(values.geoproximityType === 'region' &&
          !values.geoproximityRegion && { geoproximityRegion: 'Choose a Region.' }),
        ...(values.geoproximityType === 'local-zone' &&
          !values.localZoneGroup && { localZoneGroup: 'Choose a Local Zone group.' }),
        ...(values.geoproximityType === 'coordinates' && {
          ...(!LONGITUDE_PATTERN.test(values.longitude.trim()) && {
            longitude:
              'Enter a number between -180 and 180 with up to two decimals. Enter 180 and -180 without decimals.',
          }),
          ...(!LATITUDE_PATTERN.test(values.latitude.trim()) && {
            latitude:
              'Enter a number between -90 and 90 with up to two decimals. Enter 90 and -90 without decimals.',
          }),
        }),
        ...(!isInteger(values.bias, -MAX_BIAS, MAX_BIAS) && {
          bias: `Enter a whole number between -${MAX_BIAS} and ${MAX_BIAS}.`,
        }),
      };
    case 'ip-based':
      return values.cidrLocation ? {} : { cidrLocation: 'Choose a CIDR location.' };
    case 'az-affinity':
      return values.azLocationType === 'Global' || values.azLocationId
        ? {}
        : { azLocationId: 'Choose a location.' };
  }
}

/**
 * The other records that get a new TTL together with an edited one. Route 53 wants one TTL for all
 * weighted records of a name and type.
 */
export function othersWithSameTtl(
  values: RecordFormValues,
  record: DnsRecord,
  records: readonly DnsRecord[],
  zone: HostedZone,
): DnsRecord[] {
  const groupKey = ({ name, type }: Pick<DnsRecord, 'name' | 'type'>) =>
    recordKey({ name, type, setIdentifier: null });
  const isInGroup = (candidate: DnsRecord) =>
    candidate.routing.policy === 'weighted' &&
    candidate.ttl !== null &&
    groupKey(candidate) === groupKey(record);
  const staysInGroup =
    isInGroup(record) &&
    values.policy === 'weighted' &&
    groupKey({ name: toFullName(values.subdomain, zone), type: values.type }) === groupKey(record);
  if (!staysInGroup) return [];
  return records.filter((other) => isInGroup(other) && recordKey(other) !== recordKey(record));
}

/**
 * Every rule of the form. What only Route 53 knows, such as a name that is taken, it answers.
 * `stored` is the record that an edit was opened with.
 */
export function validateRecord(
  values: RecordFormValues,
  stored?: Pick<DnsRecord, 'type' | 'values'>,
): RecordFormErrors {
  const recordId = values.recordId.trim();
  const valueError = values.isAlias
    ? undefined
    : checkValues(
        values.type,
        readValues(values.valueText, stored?.values),
        stored?.type === values.type ? stored.values : [],
      );
  return {
    ...(/\s/.test(values.subdomain.trim()) && {
      subdomain: "The record name can't contain a blank.",
    }),
    ...(/^\.|\.\.|\.$/.test(values.subdomain.trim()) && {
      subdomain: 'The record name has an empty part. The name of the hosted zone is added to it.',
    }),
    ...(valueError && { valueText: valueError }),
    ...(!values.isAlias &&
      !isInteger(values.ttl, 0, MAX_TTL_SECONDS) && {
        ttl: `Enter a whole number between 0 and ${MAX_TTL_SECONDS}.`,
      }),
    ...(values.isAlias && !values.aliasEndpoint && { aliasEndpoint: 'Choose an endpoint.' }),
    ...(values.isAlias &&
      values.aliasEndpoint &&
      !values.aliasTarget && { aliasTarget: 'Choose where the alias routes traffic to.' }),
    ...checkRouting(values),
    ...(values.policy !== 'simple' &&
      recordId === '' && { recordId: 'Enter a record ID that no other record of this name has.' }),
    ...(recordId.length > MAX_RECORD_ID_LENGTH && {
      recordId: `The record ID can have up to ${MAX_RECORD_ID_LENGTH} characters.`,
    }),
  };
}

/** Which fields a message of `validateRecord` depends on, besides its own. */
export const ERROR_SOURCES: Partial<Record<keyof RecordFormErrors, (keyof RecordFormValues)[]>> = {
  valueText: ['valueText', 'type', 'isAlias'],
  ttl: ['ttl', 'isAlias'],
  aliasTarget: ['aliasTarget', 'aliasEndpoint', 'isAlias'],
  recordId: ['recordId', 'policy'],
  ...Object.fromEntries(ROUTING_FIELDS.map((field) => [field, [...ROUTING_FIELDS]])),
};

/** Fields that make sense only together stay together when the record changed elsewhere. */
export function reapplyRecord(
  opened: RecordFormValues,
  current: RecordFormValues,
  reopened: RecordFormValues,
): RecordFormValues {
  const isSwitched = opened.isAlias !== current.isAlias;
  return reapplyFields(opened, current, reopened, [
    isSwitched ? [...ALIAS_FIELDS, 'valueText', 'ttl'] : ALIAS_FIELDS,
    ROUTING_FIELDS,
  ]);
}

function describeRouting(values: RecordFormValues): string {
  const { policy, ...details } = toRouting(values);
  return [
    policy,
    ...Object.values(details)
      .filter(Boolean)
      .map((detail) => JSON.stringify(detail)),
  ]
    .join(' ')
    .replaceAll('"', '');
}

/** What the fields say, for the message that names the stored values which a save replaces. */
export function describeRecordValues(values: RecordFormValues): FieldTexts {
  return {
    Value: values.isAlias ? '' : values.valueText,
    'TTL (seconds)': values.isAlias ? '' : values.ttl,
    'Route traffic to': values.isAlias ? (values.aliasTarget?.dnsName ?? '') : '',
    'Evaluate target health': values.isAlias && values.evaluateTargetHealth ? 'Yes' : 'No',
    'Routing policy': describeRouting(values),
    'Health check ID': values.healthCheckId ?? '',
  };
}
