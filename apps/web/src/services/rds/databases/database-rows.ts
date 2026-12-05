import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import type { DatabaseKind } from '../rds-paths';
import { formatEngine } from '../rds-format';
import type { DbCluster, DbInstance } from '../rds-types';
import {
  activeRecommendations,
  formatClusterMultiAz,
  formatClusterSize,
  formatInstanceSize,
  formatMaintenanceStatus,
  formatRecommendationSummary,
  formatYesNo,
  instanceRole,
  ROLES,
} from './databases-format';
import type { DatabaseTarget, PendingMaintenanceAction, Recommendation } from './databases-types';

/** One row of the Databases table: a cluster or an instance, flat with a parent link. */
export interface DatabaseRow {
  key: string;
  parentKey: string | null;
  target: DatabaseTarget;
  id: string;
  status: string;
  role: string;
  engine: string;
  /** "First", "Second" or "Last"; the console's capitalisation is not captured (convention). */
  upgradeRolloutOrder: string;
  zone: string;
  size: string;
  vpc: string;
  multiAZ: string;
  recommendations: string;
  /** Active recommendations, for sorting the column. */
  recommendationCount: number;
  maintenance: string;
}

/** What the per-row reads answered; undefined while they load. */
export interface RowExtras {
  recommendations?: Recommendation[];
  maintenance?: PendingMaintenanceAction[];
}

/** A cluster and an instance may share an identifier, so the kind is part of the key. */
export function rowKey(kind: DatabaseKind, id: string): string {
  return `${kind}:${id}`;
}

function withExtras(
  row: Omit<DatabaseRow, 'recommendations' | 'recommendationCount' | 'maintenance'>,
  extras: RowExtras,
): DatabaseRow {
  return {
    ...row,
    recommendations: formatRecommendationSummary(extras.recommendations),
    recommendationCount: activeRecommendations(extras.recommendations ?? []).length,
    maintenance: formatMaintenanceStatus(extras.maintenance),
  };
}

function formatRolloutOrder(order: string | null): string {
  return order ? order.charAt(0).toUpperCase() + order.slice(1) : EMPTY_VALUE;
}

function clusterRow(cluster: DbCluster, members: DbInstance[], extras: RowExtras): DatabaseRow {
  return withExtras(
    {
      key: rowKey('cluster', cluster.id),
      parentKey: null,
      target: { kind: 'cluster', cluster },
      id: cluster.id,
      status: cluster.status,
      role: ROLES.regionalCluster,
      engine: formatEngine(cluster.engine),
      upgradeRolloutOrder: formatRolloutOrder(cluster.upgradeRolloutOrder),
      zone: DEFAULT_REGION,
      size: formatClusterSize(cluster),
      vpc: members.find((member) => member.vpcId)?.vpcId ?? EMPTY_VALUE,
      multiAZ: formatClusterMultiAz(members),
    },
    extras,
  );
}

function instanceRow(
  instance: DbInstance,
  cluster: DbCluster | null,
  parentKey: string | null,
  extras: RowExtras,
): DatabaseRow {
  return withExtras(
    {
      key: rowKey('instance', instance.id),
      parentKey,
      target: { kind: 'instance', instance, cluster },
      id: instance.id,
      status: instance.status,
      role: instanceRole(instance, cluster),
      engine: formatEngine(instance.engine),
      upgradeRolloutOrder: formatRolloutOrder(instance.upgradeRolloutOrder),
      zone: instance.availabilityZone ?? EMPTY_VALUE,
      size: formatInstanceSize(instance, cluster),
      vpc: instance.vpcId ?? EMPTY_VALUE,
      multiAZ: formatYesNo(instance.multiAZ),
    },
    extras,
  );
}

/**
 * The table's rows. With `groupResources` a cluster's members sit under the cluster and a
 * read replica under its source, as the console's "Group resources" toggle does; without it
 * every database is a top-level row.
 */
export function buildDatabaseRows(
  instances: readonly DbInstance[],
  clusters: readonly DbCluster[],
  groupResources: boolean,
  extrasFor: (key: string) => RowExtras,
): DatabaseRow[] {
  const clustersById = new Map(clusters.map((cluster) => [cluster.id, cluster]));
  const instanceIds = new Set(instances.map((instance) => instance.id));
  const rows = clusters.map((cluster) => {
    const members = instances.filter((instance) => instance.clusterId === cluster.id);
    return clusterRow(cluster, members, extrasFor(rowKey('cluster', cluster.id)));
  });
  for (const instance of instances) {
    const cluster = instance.clusterId ? (clustersById.get(instance.clusterId) ?? null) : null;
    let parentKey: string | null = null;
    if (groupResources && cluster) {
      parentKey = rowKey('cluster', cluster.id);
    } else if (groupResources && instance.readReplicaSourceId) {
      // A replica of a source outside this account or Region stays a top-level row
      if (instanceIds.has(instance.readReplicaSourceId)) {
        parentKey = rowKey('instance', instance.readReplicaSourceId);
      }
    }
    rows.push(
      instanceRow(instance, cluster, parentKey, extrasFor(rowKey('instance', instance.id))),
    );
  }
  return rows;
}
