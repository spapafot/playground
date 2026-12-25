import { request } from '../../api/client';
import type {
  BlueprintSummary,
  BucketBundle,
  CertificateSummary,
  ContainerPower,
  DatabaseBlueprint,
  DatabaseBundle,
  DiskSummary,
  DistributionPlan,
  InstanceBundle,
  InstanceSummary,
  LightsailTagInput,
  RegionInfo,
} from './lightsail-types';

const BASE = '/lightsail';

/** An API path for one resource of a collection, with its name URL-encoded. */
export function resourceApiPath(collection: string, name: string): string {
  return `${BASE}/${collection}/${encodeURIComponent(name)}`;
}

/** The shared calls: catalogs, tags, and the instance and disk lists the pickers use. */
export const lightsailApi = {
  getRegion: async (): Promise<RegionInfo> =>
    (await request<{ region: RegionInfo }>(`${BASE}/catalog/region`)).region,
  listBlueprints: async (): Promise<BlueprintSummary[]> =>
    (await request<{ blueprints: BlueprintSummary[] }>(`${BASE}/catalog/blueprints`)).blueprints,
  listBundles: async (): Promise<InstanceBundle[]> =>
    (await request<{ bundles: InstanceBundle[] }>(`${BASE}/catalog/bundles`)).bundles,
  listDatabaseBlueprints: async (): Promise<DatabaseBlueprint[]> =>
    (await request<{ blueprints: DatabaseBlueprint[] }>(`${BASE}/catalog/database-blueprints`))
      .blueprints,
  listDatabaseBundles: async (): Promise<DatabaseBundle[]> =>
    (await request<{ bundles: DatabaseBundle[] }>(`${BASE}/catalog/database-bundles`)).bundles,
  listBucketBundles: async (): Promise<BucketBundle[]> =>
    (await request<{ bundles: BucketBundle[] }>(`${BASE}/catalog/bucket-bundles`)).bundles,
  listContainerPowers: async (): Promise<ContainerPower[]> =>
    (await request<{ powers: ContainerPower[] }>(`${BASE}/catalog/container-powers`)).powers,
  listDistributionPlans: async (): Promise<DistributionPlan[]> =>
    (await request<{ bundles: DistributionPlan[] }>(`${BASE}/catalog/distribution-bundles`))
      .bundles,

  /** Saves the difference between the loaded tags and the edited ones, for any resource name. */
  replaceTags: async (
    resourceName: string,
    tags: LightsailTagInput[],
    loaded: LightsailTagInput[],
  ): Promise<void> => {
    await request<void>(`${BASE}/tags/${encodeURIComponent(resourceName)}`, {
      method: 'PUT',
      body: { tags, loaded },
    });
  },

  listInstances: async (): Promise<InstanceSummary[]> =>
    (await request<{ instances: InstanceSummary[] }>(`${BASE}/instances`)).instances,

  listCertificates: async (): Promise<CertificateSummary[]> =>
    (await request<{ certificates: CertificateSummary[] }>(`${BASE}/certificates`)).certificates,

  listDisks: async (): Promise<DiskSummary[]> =>
    (await request<{ disks: DiskSummary[] }>(`${BASE}/disks`)).disks,
  attachDisk: async (diskName: string, instanceName: string, diskPath: string): Promise<void> => {
    await request<void>(`${resourceApiPath('disks', diskName)}/attach`, {
      method: 'POST',
      body: { instanceName, diskPath },
    });
  },
  detachDisk: async (diskName: string): Promise<void> => {
    await request<void>(`${resourceApiPath('disks', diskName)}/detach`, { method: 'POST' });
  },
};
