import {
  AddTagsToResourceCommand,
  DescribeDBClustersCommand,
  DescribeDBInstancesCommand,
  ListTagsForResourceCommand,
  paginateDescribeDBClusters,
  paginateDescribeDBEngineVersions,
  paginateDescribeDBInstances,
  paginateDescribeOrderableDBInstanceOptions,
  RemoveTagsFromResourceCommand,
} from '@aws-sdk/client-rds';
import { applyListEdit } from '../../shared/loaded-state.js';
import { saveTags, type TagMap } from '../../shared/save-tags.js';
import type { RdsContext } from '../rds-context.js';
import {
  type DbClusterDto,
  type DbInstanceDto,
  isServedEngine,
  SERVED_ENGINES,
  type TagDto,
  toDbClusterDto,
  toDbInstanceDto,
  toTagDtos,
} from './rds-dtos.js';

// The emulator's maximum page size; the orderable catalog runs to thousands of rows per engine
const MAX_RECORDS = 100;
const ORDERABLE_MAX_RECORDS = 1000;

export async function listDbInstances(context: RdsContext): Promise<DbInstanceDto[]> {
  const instances: DbInstanceDto[] = [];
  const pages = paginateDescribeDBInstances({ client: context.rds() }, { MaxRecords: MAX_RECORDS });
  for await (const page of pages) {
    for (const instance of page.DBInstances ?? []) {
      instances.push(toDbInstanceDto(instance, context.emulatorHost));
    }
  }
  return instances;
}

export async function countDbInstances(context: RdsContext): Promise<number> {
  return (await listDbInstances(context)).length;
}

/** Throws DBInstanceNotFoundFault (404) for a missing instance. */
export async function getDbInstance(context: RdsContext, id: string): Promise<DbInstanceDto> {
  const result = await context
    .rds()
    .send(new DescribeDBInstancesCommand({ DBInstanceIdentifier: id }));
  const instance = result.DBInstances?.[0];
  if (!instance) throw notFound('DBInstanceNotFoundFault', `DBInstance ${id} not found.`);
  return toDbInstanceDto(instance, context.emulatorHost);
}

export async function listDbClusters(context: RdsContext): Promise<DbClusterDto[]> {
  const clusters: DbClusterDto[] = [];
  const pages = paginateDescribeDBClusters({ client: context.rds() }, { MaxRecords: MAX_RECORDS });
  for await (const page of pages) {
    for (const cluster of page.DBClusters ?? []) {
      clusters.push(toDbClusterDto(cluster, context.emulatorHost));
    }
  }
  return clusters;
}

/** Throws DBClusterNotFoundFault (404) for a missing cluster. */
export async function getDbCluster(context: RdsContext, id: string): Promise<DbClusterDto> {
  const result = await context
    .rds()
    .send(new DescribeDBClustersCommand({ DBClusterIdentifier: id }));
  const cluster = result.DBClusters?.[0];
  if (!cluster) throw notFound('DBClusterNotFoundFault', `DBCluster ${id} not found.`);
  return toDbClusterDto(cluster, context.emulatorHost);
}

export interface EngineVersionDto {
  engine: string;
  version: string;
  majorVersion: string | null;
  description: string | null;
  parameterGroupFamily: string | null;
  isDefault: boolean;
  supportsReadReplica: boolean;
  exportableLogTypes: string[];
  supportedCaCertificates: string[];
  supportedEngineModes: string[];
}

/**
 * The versions of the served engines (or one of them), oldest first as the emulator lists
 * them. The catalog also holds docdb, neptune and the records-only engines, which are dropped.
 */
export async function listEngineVersions(
  context: RdsContext,
  engine?: string,
): Promise<EngineVersionDto[]> {
  const engines = engine ? [engine] : [...SERVED_ENGINES];
  const versions: EngineVersionDto[] = [];
  for (const name of engines) {
    if (!isServedEngine(name)) continue;
    const defaults = new Set<string>();
    const defaultPages = paginateDescribeDBEngineVersions(
      { client: context.rds() },
      { Engine: name, DefaultOnly: true, MaxRecords: MAX_RECORDS },
    );
    for await (const page of defaultPages) {
      for (const version of page.DBEngineVersions ?? []) defaults.add(version.EngineVersion ?? '');
    }
    const pages = paginateDescribeDBEngineVersions(
      { client: context.rds() },
      { Engine: name, MaxRecords: MAX_RECORDS },
    );
    for await (const page of pages) {
      for (const version of page.DBEngineVersions ?? []) {
        versions.push({
          engine: version.Engine ?? name,
          version: version.EngineVersion ?? '',
          majorVersion: version.MajorEngineVersion ?? null,
          description: version.DBEngineVersionDescription ?? null,
          parameterGroupFamily: version.DBParameterGroupFamily ?? null,
          isDefault: defaults.has(version.EngineVersion ?? ''),
          supportsReadReplica: version.SupportsReadReplica ?? false,
          exportableLogTypes: version.ExportableLogTypes ?? [],
          supportedCaCertificates: version.SupportedCACertificateIdentifiers ?? [],
          supportedEngineModes: version.SupportedEngineModes ?? [],
        });
      }
    }
  }
  return versions;
}

export interface OrderableInstanceClassDto {
  instanceClass: string;
  storageTypes: string[];
  minStorage: number | null;
  maxStorage: number | null;
  multiAZCapable: boolean;
  readReplicaCapable: boolean;
  supportsStorageEncryption: boolean;
  supportsStorageAutoscaling: boolean;
  supportsPerformanceInsights: boolean;
  supportsIamDatabaseAuthentication: boolean;
  availabilityZones: string[];
}

/** One row per instance class, merging the catalog's rows per storage type. */
export async function listOrderableInstanceClasses(
  context: RdsContext,
  engine: string,
  engineVersion?: string,
): Promise<OrderableInstanceClassDto[]> {
  const byClass = new Map<string, OrderableInstanceClassDto>();
  const pages = paginateDescribeOrderableDBInstanceOptions(
    { client: context.rds() },
    { Engine: engine, EngineVersion: engineVersion, MaxRecords: ORDERABLE_MAX_RECORDS },
  );
  for await (const page of pages) {
    for (const option of page.OrderableDBInstanceOptions ?? []) {
      const instanceClass = option.DBInstanceClass ?? '';
      const existing = byClass.get(instanceClass);
      const storageType = option.StorageType;
      if (existing) {
        if (storageType && !existing.storageTypes.includes(storageType)) {
          existing.storageTypes.push(storageType);
        }
        continue;
      }
      byClass.set(instanceClass, {
        instanceClass,
        storageTypes: storageType ? [storageType] : [],
        minStorage: option.MinStorageSize ?? null,
        maxStorage: option.MaxStorageSize ?? null,
        multiAZCapable: option.MultiAZCapable ?? false,
        readReplicaCapable: option.ReadReplicaCapable ?? false,
        supportsStorageEncryption: option.SupportsStorageEncryption ?? false,
        supportsStorageAutoscaling: option.SupportsStorageAutoscaling ?? false,
        supportsPerformanceInsights: option.SupportsPerformanceInsights ?? false,
        supportsIamDatabaseAuthentication: option.SupportsIAMDatabaseAuthentication ?? false,
        availabilityZones: (option.AvailabilityZones ?? []).map((zone) => zone.Name ?? ''),
      });
    }
  }
  return [...byClass.values()].sort((left, right) =>
    compareInstanceClasses(left.instanceClass, right.instanceClass),
  );
}

// The sizes before "xlarge", smallest first; "<n>xlarge" sorts by n after them, "metal" last
const NAMED_SIZES = ['nano', 'micro', 'small', 'medium', 'large'];
const XLARGE_RANK = NAMED_SIZES.length;
const METAL_RANK = Number.MAX_SAFE_INTEGER;

function sizeRank(size: string): number {
  const named = NAMED_SIZES.indexOf(size);
  if (named !== -1) return named;
  if (size === 'xlarge') return XLARGE_RANK;
  const multiple = /^(\d+)xlarge$/.exec(size);
  if (multiple) return XLARGE_RANK + Number(multiple[1]);
  return METAL_RANK;
}

/** By family (db.t3, db.m5...), then by size, as the console lists them: micro before 2xlarge. */
export function compareInstanceClasses(left: string, right: string): number {
  const leftSize = left.slice(left.lastIndexOf('.') + 1);
  const rightSize = right.slice(right.lastIndexOf('.') + 1);
  const leftFamily = left.slice(0, left.length - leftSize.length);
  const rightFamily = right.slice(0, right.length - rightSize.length);
  if (leftFamily !== rightFamily) {
    return leftFamily.localeCompare(rightFamily, undefined, { numeric: true });
  }
  return sizeRank(leftSize) - sizeRank(rightSize) || leftSize.localeCompare(rightSize);
}

export async function listTags(context: RdsContext, resourceArn: string): Promise<TagDto[]> {
  const result = await context
    .rds()
    .send(new ListTagsForResourceCommand({ ResourceName: resourceArn }));
  return toTagDtos(result.TagList);
}

export interface TagsInput {
  tags: TagDto[];
  /** The tags that the form was opened with: only the difference is saved. */
  loaded?: TagDto[];
}

function toTagMap(tags: TagDto[]): TagMap {
  return Object.fromEntries(tags.map((tag) => [tag.key, tag.value]));
}

/** Saves what the user changed in a resource's tags. Without `loaded` it replaces all of them. */
export async function updateTags(
  context: RdsContext,
  resourceArn: string,
  { tags, loaded }: TagsInput,
): Promise<void> {
  const current = toTagMap(await listTags(context, resourceArn));
  const change = { tags: toTagMap(tags), loaded: loaded && toTagMap(loaded) };
  await saveTags(current, change, {
    remove: (TagKeys) =>
      context.rds().send(new RemoveTagsFromResourceCommand({ ResourceName: resourceArn, TagKeys })),
    set: (changed) =>
      context.rds().send(
        new AddTagsToResourceCommand({
          ResourceName: resourceArn,
          Tags: Object.entries(changed).map(([Key, Value]) => ({ Key, Value })),
        }),
      ),
  });
}

/**
 * A list that RDS replaces as a whole: what the user changed in it, on top of the current one.
 * RDS needs at least one entry, so when the edit would leave none, the user's own list is saved.
 */
export function editIdList(
  current: readonly string[],
  loaded: readonly string[] | undefined,
  desired: string[],
): string[] {
  if (!loaded) return desired;
  const edited = applyListEdit(current, loaded, desired);
  return edited.length > 0 ? edited : desired;
}

/** An error the global handler maps to 404, for a describe call that answers no item. */
function notFound(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 404 } });
}
