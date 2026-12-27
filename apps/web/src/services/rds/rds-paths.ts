export const RDS_BASE_PATH = '/rds';

const DATABASES = `${RDS_BASE_PATH}/databases`;
const INSTANCES = `${DATABASES}/instances`;
const CLUSTERS = `${DATABASES}/clusters`;
const SNAPSHOTS = `${RDS_BASE_PATH}/snapshots`;
const INSTANCE_SNAPSHOTS = `${SNAPSHOTS}/instances`;
const CLUSTER_SNAPSHOTS = `${SNAPSHOTS}/clusters`;
const SUBNET_GROUPS = `${RDS_BASE_PATH}/subnet-groups`;
const PARAMETER_GROUPS = `${RDS_BASE_PATH}/parameter-groups`;
const OPTION_GROUPS = `${RDS_BASE_PATH}/option-groups`;
const RESERVED_INSTANCES = `${RDS_BASE_PATH}/reserved-instances`;
const CAPACITY_RESERVATIONS = `${RDS_BASE_PATH}/capacity-reservations`;
const EVENT_SUBSCRIPTIONS = `${RDS_BASE_PATH}/event-subscriptions`;
const PROXIES = `${RDS_BASE_PATH}/proxies`;
const ZERO_ETL = `${RDS_BASE_PATH}/zero-etl`;

/** Which kind of resource a database or snapshot path names. */
export type DatabaseKind = 'instance' | 'cluster';
export type ParameterGroupKind = 'instance' | 'cluster';

// Identifiers are letters, digits and hyphens, but names a user typed elsewhere may not be,
// so every value is one URL-encoded path segment
const segment = encodeURIComponent;

function databasePath(kind: DatabaseKind, id: string): string {
  return `${kind === 'instance' ? INSTANCES : CLUSTERS}/${segment(id)}`;
}

function snapshotPath(kind: DatabaseKind, id: string): string {
  return `${kind === 'instance' ? INSTANCE_SNAPSHOTS : CLUSTER_SNAPSHOTS}/${segment(id)}`;
}

function parameterGroupPath(kind: ParameterGroupKind, name: string): string {
  return `${PARAMETER_GROUPS}/${kind}/${segment(name)}`;
}

/**
 * Every RDS page. "...Pattern" members are react-router patterns; the functions build links.
 * Static segments ("create") are registered before the ":id" routes of the same list.
 */
export const rdsPaths = {
  dashboard: `${RDS_BASE_PATH}/dashboard`,

  databases: DATABASES,
  createDatabase: `${DATABASES}/create`,
  instancePattern: `${INSTANCES}/:id`,
  modifyInstancePattern: `${INSTANCES}/:id/modify`,
  readReplicaPattern: `${INSTANCES}/:id/read-replica`,
  restoreInstancePointInTimePattern: `${INSTANCES}/:id/restore-point-in-time`,
  clusterPattern: `${CLUSTERS}/:id`,
  modifyClusterPattern: `${CLUSTERS}/:id/modify`,
  addReaderPattern: `${CLUSTERS}/:id/add-reader`,
  restoreClusterPointInTimePattern: `${CLUSTERS}/:id/restore-point-in-time`,
  database: databasePath,
  instance: (id: string) => databasePath('instance', id),
  cluster: (id: string) => databasePath('cluster', id),
  modifyDatabase: (kind: DatabaseKind, id: string) => `${databasePath(kind, id)}/modify`,
  readReplica: (id: string) => `${databasePath('instance', id)}/read-replica`,
  addReader: (id: string) => `${databasePath('cluster', id)}/add-reader`,
  restorePointInTime: (kind: DatabaseKind, id: string) =>
    `${databasePath(kind, id)}/restore-point-in-time`,

  snapshots: SNAPSHOTS,
  takeSnapshot: `${SNAPSHOTS}/create`,
  instanceSnapshotPattern: `${INSTANCE_SNAPSHOTS}/:id`,
  clusterSnapshotPattern: `${CLUSTER_SNAPSHOTS}/:id`,
  restoreInstanceSnapshotPattern: `${INSTANCE_SNAPSHOTS}/:id/restore`,
  restoreClusterSnapshotPattern: `${CLUSTER_SNAPSHOTS}/:id/restore`,
  copyInstanceSnapshotPattern: `${INSTANCE_SNAPSHOTS}/:id/copy`,
  copyClusterSnapshotPattern: `${CLUSTER_SNAPSHOTS}/:id/copy`,
  upgradeSnapshotPattern: `${INSTANCE_SNAPSHOTS}/:id/upgrade`,
  migrateSnapshotPattern: `${INSTANCE_SNAPSHOTS}/:id/migrate`,
  exportInstanceSnapshotPattern: `${INSTANCE_SNAPSHOTS}/:id/export`,
  exportClusterSnapshotPattern: `${CLUSTER_SNAPSHOTS}/:id/export`,
  snapshot: snapshotPath,
  restoreSnapshot: (kind: DatabaseKind, id: string) => `${snapshotPath(kind, id)}/restore`,
  copySnapshot: (kind: DatabaseKind, id: string) => `${snapshotPath(kind, id)}/copy`,
  /** Only DB instance snapshots can be upgraded. */
  upgradeSnapshot: (id: string) => `${snapshotPath('instance', id)}/upgrade`,
  /** Only DB instance snapshots can be migrated. */
  migrateSnapshot: (id: string) => `${snapshotPath('instance', id)}/migrate`,
  exportSnapshot: (kind: DatabaseKind, id: string) => `${snapshotPath(kind, id)}/export`,
  /** Take snapshot with the DB instance or cluster already chosen. */
  takeSnapshotOf: (kind: DatabaseKind, id: string) =>
    `${SNAPSHOTS}/create?${kind === 'instance' ? 'instance' : 'cluster'}=${segment(id)}`,

  exports: `${RDS_BASE_PATH}/exports`,
  automatedBackups: `${RDS_BASE_PATH}/automated-backups`,

  subnetGroups: SUBNET_GROUPS,
  createSubnetGroup: `${SUBNET_GROUPS}/create`,
  subnetGroupPattern: `${SUBNET_GROUPS}/:name`,
  editSubnetGroupPattern: `${SUBNET_GROUPS}/:name/edit`,
  subnetGroup: (name: string) => `${SUBNET_GROUPS}/${segment(name)}`,
  editSubnetGroup: (name: string) => `${SUBNET_GROUPS}/${segment(name)}/edit`,

  parameterGroups: PARAMETER_GROUPS,
  createParameterGroup: `${PARAMETER_GROUPS}/create`,
  compareParameterGroupsPattern: `${PARAMETER_GROUPS}/compare`,
  compareParameterGroups: (kind: ParameterGroupKind, first: string, second: string) =>
    `${PARAMETER_GROUPS}/compare?type=${kind}&first=${segment(first)}&second=${segment(second)}`,
  instanceParameterGroupPattern: `${PARAMETER_GROUPS}/instance/:name`,
  clusterParameterGroupPattern: `${PARAMETER_GROUPS}/cluster/:name`,
  editInstanceParameterGroupPattern: `${PARAMETER_GROUPS}/instance/:name/edit`,
  editClusterParameterGroupPattern: `${PARAMETER_GROUPS}/cluster/:name/edit`,
  parameterGroup: parameterGroupPath,
  editParameterGroup: (kind: ParameterGroupKind, name: string) =>
    `${parameterGroupPath(kind, name)}/edit`,

  optionGroups: OPTION_GROUPS,
  createOptionGroup: `${OPTION_GROUPS}/create`,
  optionGroupPattern: `${OPTION_GROUPS}/:name`,
  optionGroup: (name: string) => `${OPTION_GROUPS}/${segment(name)}`,
  addOptionPattern: `${OPTION_GROUPS}/:name/options/add`,
  addOption: (name: string) => `${OPTION_GROUPS}/${segment(name)}/options/add`,
  modifyOptionPattern: `${OPTION_GROUPS}/:name/options/:option/modify`,
  modifyOption: (name: string, option: string) =>
    `${OPTION_GROUPS}/${segment(name)}/options/${segment(option)}/modify`,

  reservedInstances: RESERVED_INSTANCES,
  purchaseReservedInstance: `${RESERVED_INSTANCES}/purchase`,
  reservedInstancePattern: `${RESERVED_INSTANCES}/:id`,
  reservedInstance: (id: string) => `${RESERVED_INSTANCES}/${segment(id)}`,
  capacityReservations: CAPACITY_RESERVATIONS,
  createCapacityReservation: `${CAPACITY_RESERVATIONS}/create`,
  capacityReservationPattern: `${CAPACITY_RESERVATIONS}/:id`,
  capacityReservation: (id: string) => `${CAPACITY_RESERVATIONS}/${segment(id)}`,

  events: `${RDS_BASE_PATH}/events`,
  eventSubscriptions: EVENT_SUBSCRIPTIONS,
  createEventSubscription: `${EVENT_SUBSCRIPTIONS}/create`,
  editEventSubscriptionPattern: `${EVENT_SUBSCRIPTIONS}/:name/edit`,
  editEventSubscription: (name: string) => `${EVENT_SUBSCRIPTIONS}/${segment(name)}/edit`,
  recommendations: `${RDS_BASE_PATH}/recommendations`,
  certificateUpdate: `${RDS_BASE_PATH}/certificate-update`,

  queryEditor: `${RDS_BASE_PATH}/query-editor`,
  databaseInsights: `${RDS_BASE_PATH}/database-insights`,

  proxies: PROXIES,
  createProxy: `${PROXIES}/create`,
  proxyPattern: `${PROXIES}/:name`,
  editProxyPattern: `${PROXIES}/:name/edit`,
  proxy: (name: string) => `${PROXIES}/${segment(name)}`,
  editProxy: (name: string) => `${PROXIES}/${segment(name)}/edit`,
  createProxyEndpointPattern: `${PROXIES}/:name/endpoints/create`,
  proxyEndpointPattern: `${PROXIES}/:name/endpoints/:endpointName`,
  createProxyEndpoint: (proxyName: string) => `${PROXIES}/${segment(proxyName)}/endpoints/create`,
  proxyEndpoint: (proxyName: string, name: string) =>
    `${PROXIES}/${segment(proxyName)}/endpoints/${segment(name)}`,

  zeroEtl: ZERO_ETL,
  createIntegration: `${ZERO_ETL}/create`,
  /** Create zero-ETL integration with the source database already chosen. */
  createIntegrationFrom: (sourceArn: string) => `${ZERO_ETL}/create?source=${segment(sourceArn)}`,
  integrationPattern: `${ZERO_ETL}/:id`,
  integration: (id: string) => `${ZERO_ETL}/${segment(id)}`,
  editIntegrationPattern: `${ZERO_ETL}/:id/edit`,
  editIntegration: (id: string) => `${ZERO_ETL}/${segment(id)}/edit`,
};
