import { request } from '../../api/client';
import type {
  DbCluster,
  DbInstance,
  EngineVersion,
  OrderableInstanceClass,
  ServedEngine,
  Tag,
} from './rds-types';

export const RDS_API_PATH = '/rds';

/** A path segment or query value, encoded. */
export const encode = encodeURIComponent;

/** The reads every area shares. Each area keeps its own calls in its <area>-api.ts. */
export const rdsSharedApi = {
  listDbInstances: async (): Promise<DbInstance[]> =>
    (await request<{ instances: DbInstance[] }>(`${RDS_API_PATH}/db-instances`)).instances,

  getDbInstance: async (id: string): Promise<DbInstance> =>
    (await request<{ instance: DbInstance }>(`${RDS_API_PATH}/db-instances/${encode(id)}`))
      .instance,

  listDbClusters: async (): Promise<DbCluster[]> =>
    (await request<{ clusters: DbCluster[] }>(`${RDS_API_PATH}/db-clusters`)).clusters,

  getDbCluster: async (id: string): Promise<DbCluster> =>
    (await request<{ cluster: DbCluster }>(`${RDS_API_PATH}/db-clusters/${encode(id)}`)).cluster,

  listEngineVersions: async (engine?: ServedEngine): Promise<EngineVersion[]> => {
    const query = engine ? `?engine=${encode(engine)}` : '';
    return (await request<{ versions: EngineVersion[] }>(`${RDS_API_PATH}/engine-versions${query}`))
      .versions;
  },

  listOrderableInstanceClasses: async (
    engine: ServedEngine,
    engineVersion?: string,
  ): Promise<OrderableInstanceClass[]> => {
    const query = new URLSearchParams({ engine });
    if (engineVersion) query.set('engineVersion', engineVersion);
    return (
      await request<{ instanceClasses: OrderableInstanceClass[] }>(
        `${RDS_API_PATH}/orderable-instance-classes?${query.toString()}`,
      )
    ).instanceClasses;
  },

  listTags: async (resourceArn: string): Promise<Tag[]> =>
    (await request<{ tags: Tag[] }>(`${RDS_API_PATH}/tags?resourceArn=${encode(resourceArn)}`))
      .tags,

  replaceTags: (resourceArn: string, tags: Tag[]): Promise<void> =>
    request<void>(`${RDS_API_PATH}/tags`, { method: 'PUT', body: { resourceArn, tags } }),
};
