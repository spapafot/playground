import { rdsPaths } from '../rds-paths';
import type { DbCluster, DbInstance } from '../rds-types';
import type { DatabaseTarget } from './databases-types';
import { isClusterMember, isReadReplica } from './databases-format';

const AVAILABLE = 'available';
const STOPPED = 'stopped';
const DELETING = 'deleting';
// A failover needs a reader to promote
const MIN_FAILOVER_MEMBERS = 2;

/** The actions a modal or the page itself runs; link actions open another area's page. */
export type DatabaseActionId =
  | 'stop'
  | 'start'
  | 'reboot'
  | 'delete'
  | 'create-read-replica'
  | 'promote'
  | 'take-snapshot'
  | 'restore-point-in-time'
  | 'add-reader'
  | 'failover';

export interface DatabaseAction {
  id: DatabaseActionId;
  text: string;
  disabled: boolean;
  /** Set for the actions that open a page instead of a dialog. */
  href?: string;
}

/** The console offers Start in place of Stop temporarily while the database is stopped. */
function stopOrStart(status: string, canStop: boolean): DatabaseAction {
  return status === STOPPED
    ? { id: 'start', text: 'Start', disabled: false }
    : { id: 'stop', text: 'Stop temporarily', disabled: status !== AVAILABLE || !canStop };
}

function instanceActions(instance: DbInstance): DatabaseAction[] {
  const isAvailable = instance.status === AVAILABLE;
  if (isClusterMember(instance)) {
    return [
      { id: 'reboot', text: 'Reboot', disabled: !isAvailable },
      { id: 'delete', text: 'Delete', disabled: instance.status === DELETING },
    ];
  }
  // AWS stops neither a read replica nor an instance that has read replicas
  const canStop = !isReadReplica(instance) && instance.readReplicaIds.length === 0;
  return [
    stopOrStart(instance.status, canStop),
    { id: 'reboot', text: 'Reboot', disabled: !isAvailable },
    { id: 'delete', text: 'Delete', disabled: instance.status === DELETING },
    {
      id: 'create-read-replica',
      text: 'Create read replica',
      disabled: !isAvailable,
      href: rdsPaths.readReplica(instance.id),
    },
    { id: 'promote', text: 'Promote', disabled: !isAvailable || !isReadReplica(instance) },
    {
      id: 'take-snapshot',
      text: 'Take snapshot',
      disabled: !isAvailable,
      href: rdsPaths.takeSnapshotOf('instance', instance.id),
    },
    {
      id: 'restore-point-in-time',
      text: 'Restore to point in time',
      disabled: instance.backupRetentionPeriod <= 0 || instance.status === DELETING,
      href: rdsPaths.restorePointInTime('instance', instance.id),
    },
  ];
}

function clusterActions(cluster: DbCluster): DatabaseAction[] {
  const isAvailable = cluster.status === AVAILABLE;
  return [
    {
      id: 'add-reader',
      text: 'Add reader',
      disabled: !isAvailable,
      href: rdsPaths.addReader(cluster.id),
    },
    stopOrStart(cluster.status, true),
    { id: 'delete', text: 'Delete', disabled: cluster.status === DELETING },
    {
      id: 'failover',
      text: 'Failover',
      disabled: !isAvailable || cluster.members.length < MIN_FAILOVER_MEMBERS,
    },
    {
      id: 'take-snapshot',
      text: 'Take snapshot',
      disabled: !isAvailable,
      href: rdsPaths.takeSnapshotOf('cluster', cluster.id),
    },
    {
      id: 'restore-point-in-time',
      text: 'Restore to point in time',
      disabled: cluster.status === DELETING,
      href: rdsPaths.restorePointInTime('cluster', cluster.id),
    },
  ];
}

/** The "Actions" items for a database, each disabled when its status does not allow it. */
export function databaseActions(target: DatabaseTarget): DatabaseAction[] {
  return target.kind === 'cluster'
    ? clusterActions(target.cluster)
    : instanceActions(target.instance);
}

/** "Modify" opens the create area's form; RDS modifies an available database only. */
export function canModify(target: DatabaseTarget): boolean {
  const status = target.kind === 'cluster' ? target.cluster.status : target.instance.status;
  return status === AVAILABLE;
}

export function modifyPath(target: DatabaseTarget): string {
  return target.kind === 'cluster'
    ? rdsPaths.modifyDatabase('cluster', target.cluster.id)
    : rdsPaths.modifyDatabase('instance', target.instance.id);
}
