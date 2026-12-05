import { type AccountQuota, DescribeAccountAttributesCommand } from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { describeRecentEvents } from './events-service.js';
import { listResourceIds } from './sources-service.js';

export interface AccountQuotaDto {
  /** The API's name, for example "DBInstances". */
  name: string;
  used: number | null;
  max: number | null;
}

export interface DashboardDto {
  dbClusters: number;
  dbInstances: number;
  /** DB snapshots and DB cluster snapshots. */
  snapshots: number;
  /** Events of the last 24 hours, the Events page's window. */
  recentEvents: number;
  quotas: AccountQuotaDto[];
}

export function toAccountQuotaDto(quota: AccountQuota): AccountQuotaDto {
  return { name: quota.AccountQuotaName ?? '', used: quota.Used ?? null, max: quota.Max ?? null };
}

/**
 * The dashboard's counts in one response. They come from the describe calls: the account
 * attributes' "Used" values leave out the default groups and are kept for the quota dialog.
 */
export async function getDashboard(context: RdsContext): Promise<DashboardDto> {
  const [instances, clusters, snapshots, clusterSnapshots, events, attributes] = await Promise.all([
    listResourceIds(context, 'db-instance'),
    listResourceIds(context, 'db-cluster'),
    listResourceIds(context, 'db-snapshot'),
    listResourceIds(context, 'db-cluster-snapshot'),
    describeRecentEvents(context),
    context.rds().send(new DescribeAccountAttributesCommand({})),
  ]);
  return {
    dbClusters: clusters.length,
    dbInstances: instances.length,
    snapshots: snapshots.length + clusterSnapshots.length,
    recentEvents: events.length,
    quotas: (attributes.AccountQuotas ?? []).map(toAccountQuotaDto),
  };
}
