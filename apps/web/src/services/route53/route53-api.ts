import { request } from '../../api/client';
import type {
  AliasTargetKind,
  AliasTargetOption,
  AwsLocations,
  CidrCollection,
  CidrLocation,
  CreateHostedZoneInput,
  DnsRecord,
  GeoLocation,
  HealthCheck,
  HostedZone,
  HostedZoneDetail,
  HostedZoneSettings,
  NewRecord,
  RecordInput,
  TaggedResourceType,
  TestAnswer,
  TestQuery,
} from './route53-types';

export type Tags = Record<string, string>;

export function zoneApiPath(zoneId: string, suffix = ''): string {
  return `/route53/hosted-zones/${encodeURIComponent(zoneId)}${suffix}`;
}

function cidrCollectionPath(collectionId: string, suffix = ''): string {
  return `/route53/cidr-collections/${encodeURIComponent(collectionId)}${suffix}`;
}

function tagsPath(resourceType: TaggedResourceType, resourceId: string): string {
  return `/route53/tags/${resourceType}/${encodeURIComponent(resourceId)}`;
}

/** Leaves out the parts of a query that have no value. */
function toQuery(parameters: Readonly<Record<string, string | undefined>>): string {
  const query = new URLSearchParams();
  for (const [name, value] of Object.entries(parameters)) {
    if (value) query.set(name, value);
  }
  return query.toString();
}

export const route53Api = {
  listHostedZones: async (): Promise<HostedZone[]> =>
    (await request<{ hostedZones: HostedZone[] }>('/route53/hosted-zones')).hostedZones,

  getHostedZone: async (zoneId: string): Promise<HostedZoneDetail> =>
    (await request<{ hostedZone: HostedZoneDetail }>(zoneApiPath(zoneId))).hostedZone,

  createHostedZone: async (input: CreateHostedZoneInput): Promise<HostedZoneDetail> =>
    (
      await request<{ hostedZone: HostedZoneDetail }>('/route53/hosted-zones', {
        method: 'POST',
        body: input,
      })
    ).hostedZone,

  /** `loaded` are the same settings as they were when the form opened. */
  updateHostedZone: (
    zoneId: string,
    settings: HostedZoneSettings,
    loaded: HostedZoneSettings,
  ): Promise<void> =>
    request<void>(zoneApiPath(zoneId), { method: 'PUT', body: { ...settings, loaded } }),

  deleteHostedZone: (zoneId: string): Promise<void> =>
    request<void>(zoneApiPath(zoneId), { method: 'DELETE' }),

  getTags: async (resourceType: TaggedResourceType, resourceId: string): Promise<Tags> =>
    (await request<{ tags: Tags }>(tagsPath(resourceType, resourceId))).tags,

  saveTags: (
    resourceType: TaggedResourceType,
    resourceId: string,
    tags: Tags,
    loaded: Tags,
  ): Promise<void> =>
    request<void>(tagsPath(resourceType, resourceId), { method: 'PUT', body: { tags, loaded } }),

  listRecords: async (zoneId: string): Promise<DnsRecord[]> =>
    (await request<{ records: DnsRecord[] }>(zoneApiPath(zoneId, '/records'))).records,

  createRecords: (zoneId: string, records: NewRecord[]): Promise<{ recordCount: number }> =>
    request(zoneApiPath(zoneId, '/records'), { method: 'POST', body: { records } }),

  /** `loaded` is the record as it was when the form opened. */
  updateRecord: (zoneId: string, loaded: DnsRecord, record: RecordInput): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/records'), { method: 'PUT', body: { loaded, record } }),

  deleteRecords: (zoneId: string, records: DnsRecord[]): Promise<void> =>
    request<void>(zoneApiPath(zoneId, '/records/delete'), { method: 'POST', body: { records } }),

  testRecord: async (zoneId: string, query: TestQuery): Promise<TestAnswer> =>
    (
      await request<{ answer: TestAnswer }>(
        `${zoneApiPath(zoneId, '/test-record')}?${toQuery({ ...query })}`,
      )
    ).answer,

  listGeoLocations: async (): Promise<GeoLocation[]> =>
    (await request<{ geoLocations: GeoLocation[] }>('/route53/geo-locations')).geoLocations,

  getAwsLocations: async (): Promise<AwsLocations> =>
    (await request<{ locations: AwsLocations }>('/route53/locations')).locations,

  listAliasTargets: async (kind: AliasTargetKind): Promise<AliasTargetOption[]> =>
    (await request<{ aliasTargets: AliasTargetOption[] }>(`/route53/alias-targets/${kind}`))
      .aliasTargets,

  listHealthChecks: async (): Promise<HealthCheck[]> =>
    (await request<{ healthChecks: HealthCheck[] }>('/route53/health-checks')).healthChecks,

  listCidrCollections: async (): Promise<CidrCollection[]> =>
    (await request<{ cidrCollections: CidrCollection[] }>('/route53/cidr-collections'))
      .cidrCollections,

  createCidrCollection: async (name: string, locations: CidrLocation[]): Promise<string> =>
    (
      await request<{ collectionId: string }>('/route53/cidr-collections', {
        method: 'POST',
        body: { name, locations },
      })
    ).collectionId,

  saveCidrLocations: (
    collectionId: string,
    locations: CidrLocation[],
    loaded: CidrLocation[],
  ): Promise<void> =>
    request<void>(cidrCollectionPath(collectionId, '/locations'), {
      method: 'PUT',
      body: { locations, loaded },
    }),

  deleteCidrCollection: (collectionId: string): Promise<void> =>
    request<void>(cidrCollectionPath(collectionId), { method: 'DELETE' }),
};
