/**
 * The shapes the databases area's own routes answer
 * (apps/api/src/services/rds/databases/databases-service.ts). Dates are ISO strings.
 */

import type { DbCluster, DbInstance } from '../rds-types';

export interface RdsEvent {
  date: string | null;
  message: string;
  categories: string[];
  sourceId: string | null;
  sourceType: string | null;
}

export interface LogFile {
  name: string;
  lastWritten: string | null;
  /** Bytes. */
  size: number | null;
}

export interface DatabaseSnapshot {
  id: string;
  arn: string;
  status: string;
  type: string | null;
  createTime: string | null;
  engine: string | null;
}

export interface PendingMaintenanceAction {
  action: string;
  description: string | null;
  optInStatus: string | null;
  autoAppliedAfterDate: string | null;
  forcedApplyDate: string | null;
  currentApplyDate: string | null;
}

export interface Recommendation {
  id: string;
  typeId: string | null;
  /** high, medium, low or informational. */
  severity: string | null;
  /** active, dismissed, pending or resolved. */
  status: string | null;
  category: string | null;
  detection: string | null;
  recommendation: string | null;
}

export interface ClusterEndpoint {
  id: string | null;
  /** WRITER, READER or CUSTOM. */
  type: string;
  customType: string | null;
  status: string | null;
  address: string;
  port: number | null;
}

export interface DeleteDatabaseInput {
  finalSnapshotId?: string;
  deleteAutomatedBackups: boolean;
}

/**
 * The database an action or a page is about: a cluster, or an instance with the cluster it
 * belongs to (null for a standalone instance or a read replica).
 */
export type DatabaseTarget =
  | { kind: 'cluster'; cluster: DbCluster }
  | { kind: 'instance'; instance: DbInstance; cluster: DbCluster | null };

export function targetId(target: DatabaseTarget): string {
  return target.kind === 'cluster' ? target.cluster.id : target.instance.id;
}
