import { EMPTY_VALUE } from '../../../../config';
import { reapplyFields } from '../../../../utils/edited-form';
import { formatYesNo } from '../../databases/databases-format';
import { reapplyIds } from '../../reapply-ids';
import { formatClientAuthType, formatIamAuth } from '../connections-format';
import type {
  ModifyProxyInput,
  Proxy,
  ProxyAuthInput,
  ProxyTargetGroup,
} from '../connections-types';
import { changedPool, editValues, idleSeconds, type ProxyFormValues } from './proxy-form';

/** What Modify proxy edits: the proxy with the target group that holds its connection pool. */
export interface OpenedProxy {
  proxy: Proxy;
  targetGroup: ProxyTargetGroup | undefined;
}

export function sameList(left: readonly string[], right: readonly string[]): boolean {
  return left.length === right.length && left.every((item) => right.includes(item));
}

export function openedValues({ proxy, targetGroup }: OpenedProxy): ProxyFormValues {
  return editValues(proxy, targetGroup);
}

/** Only what changed, with what the form was opened with; null when nothing did. */
export function proxyChanges(
  { proxy, targetGroup }: OpenedProxy,
  opened: ProxyFormValues,
  values: ProxyFormValues,
): ModifyProxyInput | null {
  const changes: ModifyProxyInput = {};
  if (values.name !== proxy.name) changes.newName = values.name;
  if (idleSeconds(values) !== idleSeconds(opened)) changes.idleClientTimeout = idleSeconds(values);
  if (values.requireTls !== proxy.requireTls) changes.requireTls = values.requireTls;
  if (values.debugLogging !== proxy.debugLogging) changes.debugLogging = values.debugLogging;
  const roleArn = values.role.mode === 'existing' ? values.role.roleArn : null;
  if (roleArn && roleArn !== proxy.roleArn) changes.roleArn = roleArn;
  if (!sameList(values.securityGroupIds, proxy.securityGroupIds)) {
    changes.securityGroupIds = values.securityGroupIds;
  }
  const auth: Partial<ProxyAuthInput> = {};
  if (!sameList(values.secretArns, opened.secretArns)) auth.secretArns = values.secretArns;
  if (values.clientPasswordAuthType !== opened.clientPasswordAuthType) {
    auth.clientPasswordAuthType = values.clientPasswordAuthType;
  }
  if (values.iamAuth !== opened.iamAuth) auth.iamAuth = values.iamAuth;
  if (Object.keys(auth).length > 0) changes.auth = auth;
  const pool = changedPool(values, targetGroup);
  if (pool) changes.connectionPool = pool;
  if (Object.keys(changes).length === 0) return null;
  const { secretArns, securityGroupIds } = opened;
  return {
    ...changes,
    loaded: {
      secretArns,
      securityGroupIds,
      poolShares: {
        maxConnectionsPercent: targetGroup?.maxConnectionsPercent ?? null,
        maxIdleConnectionsPercent: targetGroup?.maxIdleConnectionsPercent ?? null,
      },
    },
  };
}

/** The form after a refused save. The idle connections are a part of all connections. */
export function reapplyProxy(
  opened: ProxyFormValues,
  current: ProxyFormValues,
  reopened: ProxyFormValues,
): ProxyFormValues {
  return {
    ...reapplyFields(opened, current, reopened, [
      ['idleHours', 'idleMinutes'],
      ['maxConnectionsPercent', 'maxIdleConnectionsPercent'],
    ]),
    secretArns: reapplyIds(opened.secretArns, current.secretArns, reopened.secretArns),
    securityGroupIds: reapplyIds(
      opened.securityGroupIds,
      current.securityGroupIds,
      reopened.securityGroupIds,
    ),
  };
}

/**
 * The stored settings that the next save replaces, such as "Maximum idle connections: 10%". The
 * secrets and security groups are left out: a save only adds and removes the ones that the user did.
 */
export function replacedSettings(
  { proxy, targetGroup }: OpenedProxy,
  changes: ModifyProxyInput | null,
): string[] {
  if (!changes) return [];
  const { auth = {}, connectionPool: pool = {} } = changes;
  const [entry] = proxy.auth;
  const stored: [change: unknown, label: string, value: string][] = [
    [
      changes.idleClientTimeout,
      'Idle client connection timeout',
      `${proxy.idleClientTimeout ?? EMPTY_VALUE} seconds`,
    ],
    [
      pool.maxConnectionsPercent,
      'Connection pool maximum connections',
      `${targetGroup?.maxConnectionsPercent ?? EMPTY_VALUE}%`,
    ],
    [
      pool.maxIdleConnectionsPercent,
      'Maximum idle connections',
      `${targetGroup?.maxIdleConnectionsPercent ?? EMPTY_VALUE}%`,
    ],
    [
      pool.connectionBorrowTimeout,
      'Connection borrow timeout',
      `${targetGroup?.connectionBorrowTimeout ?? EMPTY_VALUE} seconds`,
    ],
    [pool.initQuery, 'Initialization query', targetGroup?.initQuery || EMPTY_VALUE],
    [changes.roleArn, 'IAM role', proxy.roleArn ?? EMPTY_VALUE],
    [
      auth.clientPasswordAuthType,
      'Client authentication type',
      formatClientAuthType(entry?.clientPasswordAuthType ?? null),
    ],
    [auth.iamAuth, 'IAM authentication', formatIamAuth(entry?.iamAuth ?? null)],
    [changes.requireTls, 'Require Transport Layer Security', formatYesNo(proxy.requireTls)],
    [changes.debugLogging, 'Enhanced logging', formatYesNo(proxy.debugLogging)],
  ];
  return stored
    .filter(([change]) => change !== undefined)
    .map(([, label, value]) => `${label}: ${value}`);
}
