import type { ResourceRecordSetRegion, RRType } from '@aws-sdk/client-route-53';

/** Every type that Route 53 knows, in the order of the console. */
export const RECORD_TYPES = [
  'A',
  'AAAA',
  'CNAME',
  'MX',
  'TXT',
  'PTR',
  'SRV',
  'SPF',
  'NAPTR',
  'CAA',
  'NS',
  'DS',
  'TLSA',
  'SSHFP',
  'HTTPS',
  'SVCB',
  'SOA',
] as const satisfies readonly RRType[];

export type RecordType = (typeof RECORD_TYPES)[number];

export const AZ_AFFINITY_LOCATION_TYPES = [
  'Global',
  'Partition',
  'Region',
  'AvailabilityZoneGroup',
  'AvailabilityZone',
] as const;

/** How Route 53 chooses between the records of one name and type, and the values for that. */
export type RecordRouting =
  | { policy: 'simple' }
  | { policy: 'weighted'; weight: number }
  | { policy: 'latency'; region: ResourceRecordSetRegion }
  | { policy: 'failover'; role: 'PRIMARY' | 'SECONDARY' }
  | { policy: 'multivalue' }
  | {
      policy: 'geolocation';
      continentCode: string | null;
      /** "*" is the default location. */
      countryCode: string | null;
      subdivisionCode: string | null;
    }
  | {
      policy: 'geoproximity';
      awsRegion: string | null;
      localZoneGroup: string | null;
      coordinates: { latitude: string; longitude: string } | null;
      bias: number;
    }
  | {
      policy: 'ip-based';
      collectionId: string;
      /** "*" is the default location. */
      locationName: string;
    }
  | {
      policy: 'az-affinity';
      locationType: (typeof AZ_AFFINITY_LOCATION_TYPES)[number];
      locationId: string | null;
    };

export interface AliasTargetDto {
  hostedZoneId: string;
  /** Without the dot at its end. */
  dnsName: string;
  evaluateTargetHealth: boolean;
}

/** What a form sends. An alias has no TTL and no values. */
export interface RecordInput {
  name: string;
  type: RecordType;
  /** The record ID, which only a simple record doesn't have. */
  setIdentifier: string | null;
  ttl: number | null;
  values: string[];
  alias: AliasTargetDto | null;
  routing: RecordRouting;
  healthCheckId: string | null;
}

export interface RecordDto extends RecordInput {
  /** Set for a record that a traffic policy made. Route 53 changes it only with the policy. */
  trafficPolicyInstanceId: string | null;
}

/** What makes a record one of its zone: records of a routing policy share their name and type. */
export type RecordIdentity = Pick<RecordInput, 'name' | 'type' | 'setIdentifier'>;
