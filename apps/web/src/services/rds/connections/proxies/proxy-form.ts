import { serviceRoleError, type ServiceRoleChoice } from '../../../../components/service-role';
import { type TagDraft, validateTags } from '../../../../utils/tags';
import type { DbCluster, DbInstance } from '../../rds-types';
import {
  CLIENT_AUTH_TYPES_BY_FAMILY,
  ENGINES_BY_FAMILY,
  identifierError,
} from '../connections-format';
import type {
  ClientPasswordAuthType,
  ConnectionPoolInput,
  IamAuthMode,
  Proxy,
  ProxyEngineFamily,
  ProxyTargetGroup,
} from '../connections-types';

export const PROXY_NAME_MAX = 60;
export const DEFAULT_IDLE_TIMEOUT_SECONDS = 1800;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const MIN_IDLE_TIMEOUT_SECONDS = 60;
const MAX_IDLE_TIMEOUT_SECONDS = 28_800;
export const DEFAULT_MAX_CONNECTIONS_PERCENT = 100;
export const DEFAULT_MAX_IDLE_CONNECTIONS_PERCENT = 50;
export const DEFAULT_BORROW_TIMEOUT_SECONDS = 120;
const MAX_BORROW_TIMEOUT_SECONDS = 300;
const MAX_PERCENT = 100;
export const MIN_PROXY_SUBNETS = 2;

/** A database the proxy can front: an instance outside a cluster, or an Aurora cluster. */
export interface ProxyTargetOption {
  kind: 'instance' | 'cluster';
  id: string;
  engine: string;
  vpcId: string | null;
  managedSecretArn: string | null;
}

export interface PoolValues {
  maxConnectionsPercent: string;
  maxIdleConnectionsPercent: string;
  connectionBorrowTimeout: string;
  initQuery: string;
}

export interface ProxyFormValues extends PoolValues {
  name: string;
  engineFamily: ProxyEngineFamily;
  idleHours: string;
  idleMinutes: string;
  target: ProxyTargetOption | null;
  role: ServiceRoleChoice;
  secretArns: string[];
  clientPasswordAuthType: ClientPasswordAuthType;
  iamAuth: IamAuthMode;
  requireTls: boolean;
  /** Null until the user changes them: then every subnet of the database's VPC is used. */
  subnetIds: string[] | null;
  securityGroupIds: string[];
  debugLogging: boolean;
  tags: TagDraft[];
}

export function idleParts(seconds: number): { idleHours: string; idleMinutes: string } {
  const totalMinutes = Math.round(seconds / SECONDS_PER_MINUTE);
  return {
    idleHours: String(Math.floor(totalMinutes / MINUTES_PER_HOUR)),
    idleMinutes: String(totalMinutes % MINUTES_PER_HOUR),
  };
}

export function idleSeconds(values: Pick<ProxyFormValues, 'idleHours' | 'idleMinutes'>): number {
  const hours = Number(values.idleHours || '0');
  const minutes = Number(values.idleMinutes || '0');
  return (hours * MINUTES_PER_HOUR + minutes) * SECONDS_PER_MINUTE;
}

export function initialCreateValues(defaultRoleName: string): ProxyFormValues {
  return {
    name: '',
    engineFamily: 'POSTGRESQL',
    ...idleParts(DEFAULT_IDLE_TIMEOUT_SECONDS),
    target: null,
    maxConnectionsPercent: String(DEFAULT_MAX_CONNECTIONS_PERCENT),
    maxIdleConnectionsPercent: String(DEFAULT_MAX_IDLE_CONNECTIONS_PERCENT),
    connectionBorrowTimeout: String(DEFAULT_BORROW_TIMEOUT_SECONDS),
    initQuery: '',
    role: { mode: 'new', roleName: defaultRoleName },
    secretArns: [],
    clientPasswordAuthType: 'POSTGRES_SCRAM_SHA_256',
    iamAuth: 'DISABLED',
    requireTls: true,
    subnetIds: null,
    securityGroupIds: [],
    debugLogging: false,
    tags: [],
  };
}

export function poolValues(group: ProxyTargetGroup | undefined): PoolValues {
  return {
    maxConnectionsPercent: String(group?.maxConnectionsPercent ?? DEFAULT_MAX_CONNECTIONS_PERCENT),
    maxIdleConnectionsPercent: String(
      group?.maxIdleConnectionsPercent ?? DEFAULT_MAX_IDLE_CONNECTIONS_PERCENT,
    ),
    connectionBorrowTimeout: String(
      group?.connectionBorrowTimeout ?? DEFAULT_BORROW_TIMEOUT_SECONDS,
    ),
    initQuery: group?.initQuery ?? '',
  };
}

/** The proxy's family as the form knows it; the API offers only these two. */
export function toEngineFamily(family: string): ProxyEngineFamily {
  return family === 'MYSQL' ? 'MYSQL' : 'POSTGRESQL';
}

export function editValues(proxy: Proxy, group: ProxyTargetGroup | undefined): ProxyFormValues {
  const family = toEngineFamily(proxy.engineFamily);
  const firstAuth = proxy.auth[0];
  const clientAuth = CLIENT_AUTH_TYPES_BY_FAMILY[family].find(
    (type) => type === firstAuth?.clientPasswordAuthType,
  );
  return {
    name: proxy.name,
    engineFamily: family,
    ...idleParts(proxy.idleClientTimeout ?? DEFAULT_IDLE_TIMEOUT_SECONDS),
    target: null,
    ...poolValues(group),
    role: { mode: 'existing', roleArn: proxy.roleArn },
    secretArns: proxy.auth.flatMap((auth) => (auth.secretArn ? [auth.secretArn] : [])),
    clientPasswordAuthType:
      clientAuth ?? CLIENT_AUTH_TYPES_BY_FAMILY[family][0] ?? 'POSTGRES_SCRAM_SHA_256',
    iamAuth: firstAuth?.iamAuth === 'REQUIRED' ? 'REQUIRED' : 'DISABLED',
    requireTls: proxy.requireTls,
    subnetIds: proxy.subnetIds,
    securityGroupIds: proxy.securityGroupIds,
    debugLogging: proxy.debugLogging,
    tags: [],
  };
}

/** The instances outside a cluster and the Aurora clusters a proxy of the family can front. */
export function targetOptions(
  family: ProxyEngineFamily,
  instances: readonly DbInstance[],
  clusters: readonly DbCluster[],
  defaultVpcId: string | null,
): ProxyTargetOption[] {
  const engines = ENGINES_BY_FAMILY[family];
  const standalone = instances
    .filter((instance) => instance.clusterId === null && engines.includes(instance.engine))
    .map((instance): ProxyTargetOption => ({
      kind: 'instance',
      id: instance.id,
      engine: instance.engine,
      vpcId: instance.vpcId,
      managedSecretArn: instance.masterUserSecret?.arn ?? null,
    }));
  const auroraClusters = clusters
    .filter((cluster) => engines.includes(cluster.engine))
    .map((cluster): ProxyTargetOption => {
      // A cluster DTO has no VPC; its members share the cluster's subnet group
      const member = instances.find((instance) => instance.clusterId === cluster.id);
      return {
        kind: 'cluster',
        id: cluster.id,
        engine: cluster.engine,
        vpcId: member?.vpcId ?? defaultVpcId,
        managedSecretArn: cluster.masterUserSecret?.arn ?? null,
      };
    });
  return [...standalone, ...auroraClusters];
}

function wholeNumberError(text: string, min: number, max: number, message: string): string | null {
  if (!/^\d+$/.test(text.trim())) return message;
  const value = Number(text);
  return value < min || value > max ? message : null;
}

export function poolErrors(values: PoolValues) {
  const maxConnections = wholeNumberError(
    values.maxConnectionsPercent,
    1,
    MAX_PERCENT,
    'Must be from 1 to 100.',
  );
  const maxIdle =
    wholeNumberError(values.maxIdleConnectionsPercent, 0, MAX_PERCENT, 'Must be from 0 to 100.') ??
    (maxConnections === null &&
    Number(values.maxIdleConnectionsPercent) > Number(values.maxConnectionsPercent)
      ? 'Must not be more than the connection pool maximum connections.'
      : null);
  return {
    maxConnectionsPercent: maxConnections,
    maxIdleConnectionsPercent: maxIdle,
    connectionBorrowTimeout: wholeNumberError(
      values.connectionBorrowTimeout,
      0,
      MAX_BORROW_TIMEOUT_SECONDS,
      'Must be from 0 to 300 seconds.',
    ),
  };
}

export function idleTimeoutError(values: Pick<ProxyFormValues, 'idleHours' | 'idleMinutes'>) {
  const parts = [values.idleHours, values.idleMinutes];
  if (parts.some((part) => part.trim() !== '' && !/^\d+$/.test(part.trim()))) {
    return 'Between 1 minute and 8 hours.';
  }
  const seconds = idleSeconds(values);
  return seconds < MIN_IDLE_TIMEOUT_SECONDS || seconds > MAX_IDLE_TIMEOUT_SECONDS
    ? 'Between 1 minute and 8 hours.'
    : null;
}

export function createErrors(values: ProxyFormValues, subnetIds: readonly string[]) {
  return {
    name: identifierError(values.name, PROXY_NAME_MAX, 'proxy identifier'),
    idleTimeout: idleTimeoutError(values),
    target: values.target ? null : 'Choose a database.',
    ...poolErrors(values),
    role: serviceRoleError(values.role),
    secrets: values.secretArns.length > 0 ? null : 'Choose at least one secret.',
    subnets: subnetIds.length >= MIN_PROXY_SUBNETS ? null : 'Choose at least two subnets.',
    tags: validateTags(values.tags).some((error) => error !== null) ? 'Fix the tags.' : null,
  };
}

/** Only the settings that differ from the target group's, or null when none changed. */
export function changedPool(
  values: PoolValues,
  group: ProxyTargetGroup | undefined,
): ConnectionPoolInput | null {
  const before = poolValues(group);
  const changes: ConnectionPoolInput = {};
  if (values.maxConnectionsPercent !== before.maxConnectionsPercent) {
    changes.maxConnectionsPercent = Number(values.maxConnectionsPercent);
  }
  if (values.maxIdleConnectionsPercent !== before.maxIdleConnectionsPercent) {
    changes.maxIdleConnectionsPercent = Number(values.maxIdleConnectionsPercent);
  }
  if (values.connectionBorrowTimeout !== before.connectionBorrowTimeout) {
    changes.connectionBorrowTimeout = Number(values.connectionBorrowTimeout);
  }
  if (values.initQuery !== before.initQuery) changes.initQuery = values.initQuery;
  // The emulator checks idle against the maximum it is sent, so a lower maximum carries both
  if (changes.maxConnectionsPercent !== undefined) {
    changes.maxIdleConnectionsPercent = Number(values.maxIdleConnectionsPercent);
  }
  return Object.keys(changes).length > 0 ? changes : null;
}
