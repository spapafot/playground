import type { MetricPoint } from '../../components/MetricChart';

export type HostedZoneTier = 'STANDARD' | 'ADVANCED';
export type FeatureStatus = 'ENABLED' | 'DISABLED';

export interface HostedZone {
  /** Without the "/hostedzone/" that Route 53 puts in front. */
  id: string;
  /** Without the dot at its end. */
  name: string;
  isPrivate: boolean;
  tier: HostedZoneTier;
  recordCount: number;
  description: string | null;
  /** The service that made the zone, null for one that a user made. */
  createdByService: string | null;
}

export interface AssociatedVpc {
  vpcId: string;
  region: string;
}

export interface HostedZoneDetail extends HostedZone {
  nameServers: string[];
  vpcs: AssociatedVpc[];
  isPublicDnsFallbackEnabled: boolean;
  acceleratedRecovery: { status: string; failureReason: string | null };
  changeHistory: { isEnabled: boolean; retentionStartsAt: string | null };
  /** By name. A private zone lists a check only after it was switched on once. */
  guardrails: GuardrailStatuses;
}

export interface CreateHostedZoneInput {
  name: string;
  description: string | null;
  isPrivate: boolean;
  tier: HostedZoneTier;
  isPublicDnsFallbackEnabled: boolean;
  vpcs: AssociatedVpc[];
  tags: Record<string, string>;
}

/** The settings of the edit page. The last two belong to private zones. */
export interface HostedZoneSettings {
  description: string | null;
  tags: Record<string, string>;
  isPublicDnsFallbackEnabled?: boolean;
  vpcs?: AssociatedVpc[];
}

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
] as const;
export type RecordType = (typeof RECORD_TYPES)[number];

export type AzAffinityLocationType =
  'Global' | 'Partition' | 'Region' | 'AvailabilityZoneGroup' | 'AvailabilityZone';

/** How Route 53 chooses between the records of one name and type, and the values for that. */
export type RecordRouting =
  | { policy: 'simple' }
  | { policy: 'weighted'; weight: number }
  | { policy: 'latency'; region: string }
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
      locationType: AzAffinityLocationType;
      locationId: string | null;
    };
export type RoutingPolicy = RecordRouting['policy'];

export interface AliasTarget {
  hostedZoneId: string;
  dnsName: string;
  evaluateTargetHealth: boolean;
}

/** What a form sends. An alias has no TTL and no values. */
export interface RecordInput {
  /** The full name, without the dot at its end. */
  name: string;
  type: RecordType;
  /** The record ID, which only a simple record doesn't have. */
  setIdentifier: string | null;
  ttl: number | null;
  values: string[];
  alias: AliasTarget | null;
  routing: RecordRouting;
  healthCheckId: string | null;
}

/** An edit with the state that the form had, so that a change made elsewhere is noticed. */
export interface RecordEdit {
  loaded: DnsRecord;
  record: RecordInput;
  /** The other records that a new TTL goes to. */
  loadedGroup: DnsRecord[];
}

export interface DnsRecord extends RecordInput {
  /** Set for a record that a traffic policy made. */
  trafficPolicyInstanceId: string | null;
}

export interface NewRecord extends RecordInput {
  isProtected: boolean;
}

export interface GeoLocation {
  continentCode: string | null;
  countryCode: string | null;
  subdivisionCode: string | null;
  name: string;
}

export interface AwsLocations {
  regions: string[];
  availabilityZones: Array<{ zoneId: string; groupName: string }>;
  localZoneGroups: string[];
}

/** The kinds of alias targets that the API lists. */
export type AliasTargetKind =
  | 'api-gateway'
  | 'cloudfront-distribution'
  | 'application-load-balancer'
  | 'network-load-balancer'
  | 's3-website'
  | 'vpc-endpoint';

export interface AliasTargetOption {
  hostedZoneId: string;
  dnsName: string;
  resourceName: string | null;
}

export interface TestQuery {
  recordName: string;
  recordType: RecordType;
  resolverIp?: string;
  clientSubnetIp?: string;
  clientSubnetMask?: string;
}

export interface TestAnswer {
  recordName: string;
  recordType: string;
  responseCode: string;
  protocol: string;
  nameserver: string;
  values: string[];
}

export interface RecordProtection {
  recordName: string;
  recordType: RecordType;
  comment: string | null;
}

export interface CidrLocation {
  name: string;
  cidrBlocks: string[];
}

export interface CidrCollection {
  id: string;
  arn: string;
  name: string;
  version: number;
  locations: CidrLocation[];
}

export type HealthCheckType =
  | 'HTTP'
  | 'HTTPS'
  | 'HTTP_STR_MATCH'
  | 'HTTPS_STR_MATCH'
  | 'TCP'
  | 'CALCULATED'
  | 'CLOUDWATCH_METRIC'
  | 'RECOVERY_CONTROL';

/** What an alarm without enough data counts as. */
export type InsufficientDataStatus = 'LastKnownStatus' | 'Healthy' | 'Unhealthy';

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
  regions: string[];
  isInverted: boolean;
  isDisabled: boolean;
  childHealthCheckIds: string[];
  healthThreshold: number | null;
  alarm: { name: string; region: string } | null;
  insufficientDataStatus: InsufficientDataStatus | null;
}

export interface HealthCheck extends HealthCheckSettings {
  id: string;
  /** From the tag "Name". */
  name: string | null;
  version: number;
}

export interface CreateHealthCheckInput {
  settings: HealthCheckSettings;
  /** With the name as the tag "Name". */
  tags: Record<string, string>;
}

export interface NamedHealthCheckSettings {
  name: string | null;
  settings: HealthCheckSettings;
}

export interface HealthStatus {
  healthCheckId: string;
  /** null while there is no datapoint. */
  isHealthy: boolean | null;
  /** The last 24 hours: 1 for a period in which the health check was always healthy. */
  history: MetricPoint[];
}

export interface CheckerObservation {
  region: string;
  ipAddress: string;
  checkedAt: string | null;
  status: string;
}

export interface HealthCheckers {
  current: CheckerObservation[];
  lastFailure: CheckerObservation[];
}

export interface SourceSubnet {
  subnetId: string;
  availabilityZoneId: string;
  securityGroupIds: string[];
}

export interface HealthCheckSource {
  id: string;
  name: string | null;
  status: string;
  statusReason: string | null;
  vpcId: string;
  subnets: SourceSubnet[];
}

/** The resources of Route 53 that take tags, as its API names them. */
export type TaggedResourceType = 'hostedzone' | 'healthcheck' | 'healthchecksource';

export type GuardrailName =
  | 'NS_OCCLUSION_CHECK'
  | 'NS_FORMAT_CHECK'
  | 'NS_DELEGATION_AUTHORITY_CHECK'
  | 'ALIAS_TARGET_CHECK'
  | 'ACTIVE_RECORD_CHECK'
  | 'ACTIVE_DELEGATION_CHECK';
export type GuardrailStatuses = Partial<Record<GuardrailName, FeatureStatus>>;

export interface KeySigningKey {
  name: string;
  status: string;
  statusMessage: string | null;
  kmsKeyArn: string;
  createdAt: string | null;
  lastModifiedAt: string | null;
  keyTag: number | null;
  flag: number | null;
  signingAlgorithm: string;
  signingAlgorithmType: number | null;
  digestAlgorithm: string;
  digestAlgorithmType: number | null;
  digest: string;
  publicKey: string;
  dnskeyRecord: string;
  dsRecord: string;
}

export interface Dnssec {
  /** NOT_SIGNING, SIGNING, DELETING, ACTION_NEEDED or INTERNAL_FAILURE. */
  status: string;
  statusMessage: string | null;
  keySigningKeys: KeySigningKey[];
}

export interface NewKeySigningKey {
  name: string;
  kmsKey: { arn: string } | { newAlias: string };
}

export interface ChangeBatch {
  changeId: string;
  operation: string;
  submittedAt: string | null;
  submittedBy: string | null;
  requestId: string | null;
  comment: string | null;
  changeCount: number;
}

export interface RecordChange {
  changeId: string;
  operation: string;
  submittedAt: string | null;
  submittedBy: string | null;
  action: string;
  record: DnsRecord;
}
