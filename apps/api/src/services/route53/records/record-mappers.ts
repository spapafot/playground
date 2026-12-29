import type { AliasTarget, ResourceRecordSet } from '@aws-sdk/client-route-53';
import { isDeepStrictEqual } from 'node:util';
import { toHostedZoneId, toNameKey, toReadableName, withoutFinalDot } from '../resource-names.js';
import type {
  AliasTargetDto,
  RecordDto,
  RecordIdentity,
  RecordInput,
  RecordRouting,
  RecordType,
} from './record-types.js';

/** The fields of a record set that belong to its routing policy. */
type RoutingFields = Pick<
  ResourceRecordSet,
  | 'Weight'
  | 'Region'
  | 'Failover'
  | 'MultiValueAnswer'
  | 'GeoLocation'
  | 'GeoProximityLocation'
  | 'CidrRoutingConfig'
  | 'AZAffinity'
>;

function toRouting(set: ResourceRecordSet): RecordRouting {
  if (set.Weight !== undefined) return { policy: 'weighted', weight: set.Weight };
  if (set.Region) return { policy: 'latency', region: set.Region };
  if (set.Failover) return { policy: 'failover', role: set.Failover };
  if (set.MultiValueAnswer) return { policy: 'multivalue' };
  if (set.GeoLocation) {
    return {
      policy: 'geolocation',
      continentCode: set.GeoLocation.ContinentCode ?? null,
      countryCode: set.GeoLocation.CountryCode ?? null,
      subdivisionCode: set.GeoLocation.SubdivisionCode ?? null,
    };
  }
  if (set.GeoProximityLocation) {
    const { AWSRegion, LocalZoneGroup, Coordinates, Bias } = set.GeoProximityLocation;
    return {
      policy: 'geoproximity',
      awsRegion: AWSRegion ?? null,
      localZoneGroup: LocalZoneGroup ?? null,
      coordinates: Coordinates
        ? { latitude: Coordinates.Latitude ?? '', longitude: Coordinates.Longitude ?? '' }
        : null,
      bias: Bias ?? 0,
    };
  }
  if (set.CidrRoutingConfig) {
    return {
      policy: 'ip-based',
      collectionId: set.CidrRoutingConfig.CollectionId ?? '',
      locationName: set.CidrRoutingConfig.LocationName ?? '',
    };
  }
  if (set.AZAffinity) {
    return {
      policy: 'az-affinity',
      locationType: set.AZAffinity.LocationType ?? 'Global',
      locationId: set.AZAffinity.LocationId ?? null,
    };
  }
  return { policy: 'simple' };
}

function toAlias(target: AliasTarget | undefined): AliasTargetDto | null {
  if (!target) return null;
  return {
    hostedZoneId: toHostedZoneId(target.HostedZoneId),
    dnsName: toReadableName(target.DNSName ?? ''),
    evaluateTargetHealth: target.EvaluateTargetHealth ?? false,
  };
}

export function toRecord(set: ResourceRecordSet): RecordDto {
  return {
    name: toReadableName(set.Name ?? ''),
    type: set.Type as RecordType,
    setIdentifier: set.SetIdentifier ?? null,
    ttl: set.TTL ?? null,
    values: (set.ResourceRecords ?? []).map((record) => record.Value ?? ''),
    alias: toAlias(set.AliasTarget),
    routing: toRouting(set),
    healthCheckId: set.HealthCheckId ?? null,
    trafficPolicyInstanceId: set.TrafficPolicyInstanceId ?? null,
  };
}

function toRoutingFields(routing: RecordRouting): RoutingFields {
  switch (routing.policy) {
    case 'simple':
      return {};
    case 'weighted':
      return { Weight: routing.weight };
    case 'latency':
      return { Region: routing.region };
    case 'failover':
      return { Failover: routing.role };
    case 'multivalue':
      return { MultiValueAnswer: true };
    case 'geolocation':
      return {
        GeoLocation: {
          ContinentCode: routing.continentCode ?? undefined,
          CountryCode: routing.countryCode ?? undefined,
          SubdivisionCode: routing.subdivisionCode ?? undefined,
        },
      };
    case 'geoproximity':
      return {
        GeoProximityLocation: {
          AWSRegion: routing.awsRegion ?? undefined,
          LocalZoneGroup: routing.localZoneGroup ?? undefined,
          Coordinates: routing.coordinates
            ? {
                Latitude: routing.coordinates.latitude,
                Longitude: routing.coordinates.longitude,
              }
            : undefined,
          Bias: routing.bias,
        },
      };
    case 'ip-based':
      return {
        CidrRoutingConfig: {
          CollectionId: routing.collectionId,
          LocationName: routing.locationName,
        },
      };
    case 'az-affinity':
      return {
        AZAffinity: {
          LocationType: routing.locationType,
          LocationId: routing.locationId ?? undefined,
        },
      };
  }
}

function withoutUndefined<Fields extends object>(fields: Fields): Fields {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as Fields;
}

/** The record set of a form. The name goes in as the user typed it. */
export function toResourceRecordSet(record: RecordInput): ResourceRecordSet {
  const target: Partial<ResourceRecordSet> = record.alias
    ? {
        AliasTarget: {
          HostedZoneId: record.alias.hostedZoneId,
          DNSName: record.alias.dnsName,
          EvaluateTargetHealth: record.alias.evaluateTargetHealth,
        },
      }
    : { TTL: record.ttl ?? undefined, ResourceRecords: record.values.map((Value) => ({ Value })) };
  return withoutUndefined({
    Name: record.name,
    Type: record.type,
    SetIdentifier: record.setIdentifier ?? undefined,
    ...toRoutingFields(record.routing),
    ...target,
    HealthCheckId: record.healthCheckId ?? undefined,
  });
}

/**
 * The record set after an edit. What the edit leaves as it is comes from the stored record set
 * itself, so a value never changes only because it was read and written again.
 */
export function applyRecordEdit(stored: ResourceRecordSet, edited: RecordInput): ResourceRecordSet {
  const before = toRecord(stored);
  const after = toResourceRecordSet(edited);
  const isSame = (field: keyof RecordInput) => isDeepStrictEqual(before[field], edited[field]);
  return withoutUndefined({
    ...after,
    Name: isSame('name') ? stored.Name : after.Name,
    ...(isSame('values') && { ResourceRecords: edited.alias ? undefined : stored.ResourceRecords }),
    ...(isSame('alias') && { AliasTarget: stored.AliasTarget }),
    ...(isSame('routing') && {
      GeoLocation: stored.GeoLocation,
      GeoProximityLocation: stored.GeoProximityLocation,
      CidrRoutingConfig: stored.CidrRoutingConfig,
      AZAffinity: stored.AZAffinity,
    }),
  });
}

/** The same text for the same record: name, type and record ID together. */
export function toRecordKey({ name, type, setIdentifier }: RecordIdentity): string {
  return JSON.stringify([toNameKey(name), type, setIdentifier]);
}

/** "A record www.example.com" or "A record www.example.com (heavy)", for messages. */
export function describeRecord({ name, type, setIdentifier }: RecordIdentity): string {
  const recordId = setIdentifier === null ? '' : ` (${setIdentifier})`;
  return `The ${type} record ${withoutFinalDot(name)}${recordId}`;
}
