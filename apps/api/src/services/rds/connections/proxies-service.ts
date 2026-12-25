import {
  CreateRoleCommand,
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  paginateListRoles,
  PutRolePolicyCommand,
  type Role,
} from '@aws-sdk/client-iam';
import {
  type ClientPasswordAuthType,
  CreateDBProxyCommand,
  type DBProxy,
  type DBProxyTarget,
  type DBProxyTargetGroup,
  DeleteDBProxyCommand,
  DescribeDBProxiesCommand,
  DescribeDBProxyTargetGroupsCommand,
  type EngineFamily,
  type IAMAuthMode,
  ModifyDBProxyCommand,
  ModifyDBProxyTargetGroupCommand,
  paginateDescribeDBProxies,
  paginateDescribeDBProxyTargets,
  RegisterDBProxyTargetsCommand,
  type UserAuthConfig,
  type UserAuthConfigInfo,
} from '@aws-sdk/client-rds';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { type OnFailure, withReportedRollback } from '../../shared/reported-rollback.js';
import type { RdsContext } from '../rds-context.js';
import { type EndpointDto, parseHostPort, toEndpointDto } from '../shared/endpoint.js';
import { type TagDto, toIsoString } from '../shared/rds-dtos.js';
import { editIdList } from '../shared/shared-service.js';

export const RDS_SERVICE_PRINCIPAL = 'rds.amazonaws.com';
export const DEFAULT_TARGET_GROUP = 'default';
/** The engine families Playground offers; the emulator has no SQL Server wire. */
export const PROXY_ENGINE_FAMILIES = ['POSTGRESQL', 'MYSQL'] as const;
export const CLIENT_PASSWORD_AUTH_TYPES = [
  'POSTGRES_SCRAM_SHA_256',
  'POSTGRES_MD5',
  'MYSQL_NATIVE_PASSWORD',
  'MYSQL_CACHING_SHA2_PASSWORD',
] as const;
export const IAM_AUTH_MODES = ['DISABLED', 'REQUIRED'] as const;
const PROXY_POLICY_NAME = 'RdsProxySecretsAccess';
const MAX_RECORDS = 100;

export interface ProxyAuthDto {
  secretArn: string | null;
  authScheme: string | null;
  iamAuth: string | null;
  clientPasswordAuthType: string | null;
  description: string | null;
}

export interface ProxyDto {
  name: string;
  arn: string;
  status: string;
  engineFamily: string;
  /** The listener a client on this machine dials; the emulator publishes "0.0.0.0:<port>". */
  endpoint: EndpointDto | null;
  vpcId: string | null;
  subnetIds: string[];
  securityGroupIds: string[];
  roleArn: string | null;
  requireTls: boolean;
  /** Seconds. */
  idleClientTimeout: number | null;
  debugLogging: boolean;
  auth: ProxyAuthDto[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ProxyTargetGroupDto {
  name: string;
  arn: string | null;
  status: string | null;
  isDefault: boolean;
  maxConnectionsPercent: number | null;
  maxIdleConnectionsPercent: number | null;
  /** Seconds. */
  connectionBorrowTimeout: number | null;
  initQuery: string | null;
  sessionPinningFilters: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ProxyTargetDto {
  targetArn: string | null;
  /** The instance or cluster identifier. */
  rdsResourceId: string | null;
  trackedClusterId: string | null;
  /** RDS_INSTANCE, RDS_SERVERLESS_ENDPOINT or TRACKED_CLUSTER. */
  type: string | null;
  role: string | null;
  endpoint: EndpointDto | null;
  state: string | null;
  reason: string | null;
  description: string | null;
}

export interface ServiceRoleDto {
  name: string;
  arn: string;
  servicePrincipals: string[];
  createdAt: string | null;
}

export function toProxyDto(proxy: DBProxy, emulatorHost: string): ProxyDto {
  return {
    name: proxy.DBProxyName ?? '',
    arn: proxy.DBProxyArn ?? '',
    status: proxy.Status ?? 'unknown',
    engineFamily: proxy.EngineFamily ?? '',
    endpoint: parseHostPort(proxy.Endpoint, emulatorHost),
    vpcId: proxy.VpcId ?? null,
    subnetIds: proxy.VpcSubnetIds ?? [],
    securityGroupIds: proxy.VpcSecurityGroupIds ?? [],
    roleArn: proxy.RoleArn ?? null,
    requireTls: proxy.RequireTLS ?? false,
    idleClientTimeout: proxy.IdleClientTimeout ?? null,
    debugLogging: proxy.DebugLogging ?? false,
    auth: (proxy.Auth ?? []).map((auth) => ({
      secretArn: auth.SecretArn ?? null,
      authScheme: auth.AuthScheme ?? null,
      iamAuth: auth.IAMAuth ?? null,
      clientPasswordAuthType: auth.ClientPasswordAuthType ?? null,
      description: auth.Description ?? null,
    })),
    createdAt: toIsoString(proxy.CreatedDate),
    updatedAt: toIsoString(proxy.UpdatedDate),
  };
}

export function toTargetGroupDto(group: DBProxyTargetGroup): ProxyTargetGroupDto {
  const pool = group.ConnectionPoolConfig;
  return {
    name: group.TargetGroupName ?? '',
    arn: group.TargetGroupArn ?? null,
    status: group.Status ?? null,
    isDefault: group.IsDefault ?? false,
    maxConnectionsPercent: pool?.MaxConnectionsPercent ?? null,
    maxIdleConnectionsPercent: pool?.MaxIdleConnectionsPercent ?? null,
    connectionBorrowTimeout: pool?.ConnectionBorrowTimeout ?? null,
    initQuery: pool?.InitQuery || null,
    sessionPinningFilters: pool?.SessionPinningFilters ?? [],
    createdAt: toIsoString(group.CreatedDate),
    updatedAt: toIsoString(group.UpdatedDate),
  };
}

export function toTargetDto(target: DBProxyTarget, emulatorHost: string): ProxyTargetDto {
  return {
    targetArn: target.TargetArn ?? null,
    rdsResourceId: target.RdsResourceId ?? null,
    trackedClusterId: target.TrackedClusterId ?? null,
    type: target.Type ?? null,
    role: target.Role ?? null,
    endpoint: toEndpointDto(target.Endpoint, target.Port, emulatorHost),
    state: target.TargetHealth?.State ?? null,
    reason: target.TargetHealth?.Reason ?? null,
    description: target.TargetHealth?.Description ?? null,
  };
}

export async function listProxies(context: RdsContext): Promise<ProxyDto[]> {
  const proxies: ProxyDto[] = [];
  const pages = paginateDescribeDBProxies({ client: context.rds() }, { MaxRecords: MAX_RECORDS });
  for await (const page of pages) {
    proxies.push(...(page.DBProxies ?? []).map((proxy) => toProxyDto(proxy, context.emulatorHost)));
  }
  return proxies;
}

/** Throws DBProxyNotFoundFault (404) for a missing proxy. */
export async function getProxy(context: RdsContext, name: string): Promise<ProxyDto> {
  const result = await context.rds().send(new DescribeDBProxiesCommand({ DBProxyName: name }));
  const proxy = result.DBProxies?.[0];
  if (!proxy) throw proxyNotFound(name);
  return toProxyDto(proxy, context.emulatorHost);
}

export async function listTargetGroups(
  context: RdsContext,
  name: string,
): Promise<ProxyTargetGroupDto[]> {
  const result = await context
    .rds()
    .send(new DescribeDBProxyTargetGroupsCommand({ DBProxyName: name }));
  return (result.TargetGroups ?? []).map(toTargetGroupDto);
}

export async function listTargets(context: RdsContext, name: string): Promise<ProxyTargetDto[]> {
  const targets: ProxyTargetDto[] = [];
  const pages = paginateDescribeDBProxyTargets(
    { client: context.rds() },
    { DBProxyName: name, TargetGroupName: DEFAULT_TARGET_GROUP, MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    targets.push(
      ...(page.Targets ?? []).map((target) => toTargetDto(target, context.emulatorHost)),
    );
  }
  return targets;
}

export type ProxyRoleChoice =
  { mode: 'new'; roleName: string } | { mode: 'existing'; roleArn: string };

export interface ProxyAuthInput {
  secretArns: string[];
  clientPasswordAuthType: (typeof CLIENT_PASSWORD_AUTH_TYPES)[number];
  iamAuth: (typeof IAM_AUTH_MODES)[number];
}

export interface ConnectionPoolInput {
  maxConnectionsPercent?: number;
  maxIdleConnectionsPercent?: number;
  connectionBorrowTimeout?: number;
  initQuery?: string;
}

export interface CreateProxyInput extends ProxyAuthInput {
  name: string;
  engineFamily: (typeof PROXY_ENGINE_FAMILIES)[number];
  idleClientTimeout: number;
  requireTls: boolean;
  debugLogging: boolean;
  role: ProxyRoleChoice;
  subnetIds: string[];
  securityGroupIds: string[];
  target: { kind: 'instance' | 'cluster'; id: string };
  connectionPool: ConnectionPoolInput;
  tags: TagDto[];
}

function toUserAuthConfigs(auth: ProxyAuthInput): UserAuthConfig[] {
  return auth.secretArns.map((secretArn) => ({
    AuthScheme: 'SECRETS',
    SecretArn: secretArn,
    IAMAuth: auth.iamAuth satisfies IAMAuthMode,
    ClientPasswordAuthType: auth.clientPasswordAuthType satisfies ClientPasswordAuthType,
  }));
}

/** "arn:aws:secretsmanager:<region>:<account>:secret:..." → its region and account. */
function regionAndAccount(arn: string): { region: string; account: string } {
  const [, , , region = '', account = ''] = arn.split(':');
  return { region, account };
}

/**
 * The policy the console gives the role it creates for a proxy: read the chosen secrets, and
 * decrypt them through Secrets Manager. The emulator reports every target AUTH_FAILURE until the
 * role may read every secret of the proxy.
 */
export function proxySecretsPolicy(secretArns: readonly string[]): string {
  const { region, account } = regionAndAccount(secretArns[0] ?? '');
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      {
        Sid: 'GetSecretValue',
        Effect: 'Allow',
        Action: ['secretsmanager:GetSecretValue'],
        Resource: [...secretArns],
      },
      {
        Sid: 'DecryptSecretValue',
        Effect: 'Allow',
        Action: ['kms:Decrypt'],
        Resource: `arn:aws:kms:${region}:${account}:key/*`,
        Condition: {
          StringEquals: { 'kms:ViaService': `secretsmanager.${region}.amazonaws.com` },
        },
      },
    ],
  });
}

async function createProxyRole(
  context: RdsContext,
  roleName: string,
  secretArns: readonly string[],
  onFailure: OnFailure,
): Promise<string> {
  const created = await context.iam().send(
    new CreateRoleCommand({
      RoleName: roleName,
      Description: 'Lets an RDS Proxy read its Secrets Manager secrets.',
      AssumeRolePolicyDocument: JSON.stringify({
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: { Service: RDS_SERVICE_PRINCIPAL },
            Action: 'sts:AssumeRole',
          },
        ],
      }),
    }),
  );
  onFailure(
    () => context.iam().send(new DeleteRoleCommand({ RoleName: roleName })),
    `The IAM role ${roleName} stays.`,
  );
  const policy = { RoleName: roleName, PolicyName: PROXY_POLICY_NAME };
  await context
    .iam()
    .send(new PutRolePolicyCommand({ ...policy, PolicyDocument: proxySecretsPolicy(secretArns) }));
  onFailure(() => context.iam().send(new DeleteRolePolicyCommand(policy)));
  return created.Role?.Arn ?? '';
}

async function modifyTargetGroup(
  context: RdsContext,
  proxyName: string,
  targetGroupName: string,
  pool: ConnectionPoolInput,
): Promise<ProxyTargetGroupDto> {
  const result = await context.rds().send(
    new ModifyDBProxyTargetGroupCommand({
      DBProxyName: proxyName,
      TargetGroupName: targetGroupName,
      ConnectionPoolConfig: {
        MaxConnectionsPercent: pool.maxConnectionsPercent,
        MaxIdleConnectionsPercent: pool.maxIdleConnectionsPercent,
        ConnectionBorrowTimeout: pool.connectionBorrowTimeout,
        InitQuery: pool.initQuery,
      },
    }),
  );
  return toTargetGroupDto(result.DBProxyTargetGroup ?? { TargetGroupName: targetGroupName });
}

function hasPoolSettings(pool: ConnectionPoolInput): boolean {
  return Object.values(pool).some((value) => value !== undefined);
}

/**
 * CreateDBProxy, then the target group's pool settings, then RegisterDBProxyTargets, as the
 * console's Create proxy does. A new role is created first, with access to the chosen secrets.
 * When a step fails, what the earlier ones made is deleted again.
 */
export function createProxy(context: RdsContext, input: CreateProxyInput): Promise<ProxyDto> {
  return withReportedRollback('Delete it before you try again.', (onFailure) =>
    createProxySteps(context, input, onFailure),
  );
}

async function createProxySteps(
  context: RdsContext,
  input: CreateProxyInput,
  onFailure: OnFailure,
): Promise<ProxyDto> {
  const roleArn =
    input.role.mode === 'new'
      ? await createProxyRole(context, input.role.roleName, input.secretArns, onFailure)
      : input.role.roleArn;
  const created = await context.rds().send(
    new CreateDBProxyCommand({
      DBProxyName: input.name,
      EngineFamily: input.engineFamily satisfies EngineFamily,
      Auth: toUserAuthConfigs(input),
      RoleArn: roleArn,
      VpcSubnetIds: input.subnetIds,
      VpcSecurityGroupIds: input.securityGroupIds.length > 0 ? input.securityGroupIds : undefined,
      RequireTLS: input.requireTls,
      IdleClientTimeout: input.idleClientTimeout,
      DebugLogging: input.debugLogging,
      Tags: input.tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
    }),
  );
  onFailure(() => deleteProxy(context, input.name), `The proxy ${input.name} stays.`);
  if (hasPoolSettings(input.connectionPool)) {
    await modifyTargetGroup(context, input.name, DEFAULT_TARGET_GROUP, input.connectionPool);
  }
  await context.rds().send(
    new RegisterDBProxyTargetsCommand({
      DBProxyName: input.name,
      TargetGroupName: DEFAULT_TARGET_GROUP,
      DBInstanceIdentifiers: input.target.kind === 'instance' ? [input.target.id] : undefined,
      DBClusterIdentifiers: input.target.kind === 'cluster' ? [input.target.id] : undefined,
    }),
  );
  return toProxyDto(created.DBProxy ?? { DBProxyName: input.name }, context.emulatorHost);
}

/** The shares of the connections. The idle ones cannot be more than all of them. */
export interface PoolShares {
  maxConnectionsPercent: number | null;
  maxIdleConnectionsPercent: number | null;
}

interface LoadedProxy {
  /** The lists that RDS replaces as a whole: the difference is applied to the current ones. */
  secretArns?: string[];
  securityGroupIds?: string[];
  /** Compared with the current shares, as a save of one of them is a decision on both. */
  poolShares?: PoolShares;
}

export interface ModifyProxyInput {
  newName?: string;
  idleClientTimeout?: number;
  requireTls?: boolean;
  debugLogging?: boolean;
  roleArn?: string;
  securityGroupIds?: string[];
  /** Only the authentication settings that the user changed. */
  auth?: Partial<ProxyAuthInput>;
  /** The changed settings of the target group's connection pool. */
  connectionPool?: ConnectionPoolInput;
  /** What the form was opened with. */
  loaded?: LoadedProxy;
}

/**
 * RDS replaces the authentication entries as a whole. An entry that stays keeps what the form does
 * not know, such as its description, and its own settings unless the user changed them.
 */
function editAuthConfigs(
  current: UserAuthConfigInfo[],
  auth: Partial<ProxyAuthInput>,
  loaded: ModifyProxyInput['loaded'],
): UserAuthConfig[] {
  const settings = {
    ...(auth.iamAuth ? { IAMAuth: auth.iamAuth } : {}),
    ...(auth.clientPasswordAuthType ? { ClientPasswordAuthType: auth.clientPasswordAuthType } : {}),
  };
  const currentArns = current.flatMap((entry) => entry.SecretArn ?? []);
  const secretArns = auth.secretArns
    ? editIdList(currentArns, loaded?.secretArns, auth.secretArns)
    : currentArns;
  const kept = current.filter((entry) => !entry.SecretArn || secretArns.includes(entry.SecretArn));
  const added = secretArns.filter((secretArn) => !currentArns.includes(secretArn));
  const [first] = current;
  return [
    ...kept.map((entry) => ({ ...entry, ...settings })),
    ...added.map((secretArn) => ({
      AuthScheme: 'SECRETS' as const,
      SecretArn: secretArn,
      IAMAuth: first?.IAMAuth,
      ClientPasswordAuthType: first?.ClientPasswordAuthType,
      ...settings,
    })),
  ];
}

/** Saves the pool first, under the current name, then the proxy, which may get a new one. */
export async function modifyProxy(
  context: RdsContext,
  name: string,
  { connectionPool, loaded, ...input }: ModifyProxyInput,
): Promise<ProxyDto> {
  const { DBProxies } = await context
    .rds()
    .send(new DescribeDBProxiesCommand({ DBProxyName: name }));
  const current = DBProxies?.[0];
  if (!current) throw proxyNotFound(name);
  const hasProxyChanges = Object.values(input).some((value) => value !== undefined);

  return withReportedRollback(
    `The new connection pool settings of ${name} stay.`,
    async (onFailure) => {
      if (connectionPool && hasPoolSettings(connectionPool)) {
        await editConnectionPool(context, name, connectionPool, loaded?.poolShares, onFailure);
      }
      if (!hasProxyChanges) return toProxyDto(current, context.emulatorHost);
      const result = await context.rds().send(
        new ModifyDBProxyCommand({
          DBProxyName: name,
          NewDBProxyName: input.newName,
          IdleClientTimeout: input.idleClientTimeout,
          RequireTLS: input.requireTls,
          DebugLogging: input.debugLogging,
          RoleArn: input.roleArn,
          SecurityGroups:
            input.securityGroupIds &&
            editIdList(
              current.VpcSecurityGroupIds ?? [],
              loaded?.securityGroupIds,
              input.securityGroupIds,
            ),
          Auth: input.auth && editAuthConfigs(current.Auth ?? [], input.auth, loaded),
        }),
      );
      return toProxyDto(result.DBProxy ?? { DBProxyName: name }, context.emulatorHost);
    },
  );
}

async function editConnectionPool(
  context: RdsContext,
  proxyName: string,
  pool: ConnectionPoolInput,
  loadedShares: PoolShares | undefined,
  onFailure: OnFailure,
): Promise<void> {
  const groups = await listTargetGroups(context, proxyName);
  const group = groups.find(({ isDefault }) => isDefault) ?? groups[0];
  const groupName = group?.name ?? DEFAULT_TARGET_GROUP;
  if (pool.maxConnectionsPercent !== undefined || pool.maxIdleConnectionsPercent !== undefined) {
    assertLoadedState(`The connection pool of proxy ${proxyName}`, loadedShares, {
      maxConnectionsPercent: group?.maxConnectionsPercent ?? null,
      maxIdleConnectionsPercent: group?.maxIdleConnectionsPercent ?? null,
    });
  }
  const stored: ConnectionPoolInput = {
    maxConnectionsPercent: group?.maxConnectionsPercent ?? undefined,
    maxIdleConnectionsPercent: group?.maxIdleConnectionsPercent ?? undefined,
    connectionBorrowTimeout: group?.connectionBorrowTimeout ?? undefined,
    initQuery: group?.initQuery ?? '',
  };
  // The emulator checks the idle connections against the maximum that it is sent
  const idle =
    pool.maxConnectionsPercent === undefined
      ? {}
      : { maxIdleConnectionsPercent: stored.maxIdleConnectionsPercent };
  await modifyTargetGroup(context, proxyName, groupName, { ...idle, ...pool });
  onFailure(() => modifyTargetGroup(context, proxyName, groupName, stored));
}

export async function deleteProxy(context: RdsContext, name: string): Promise<void> {
  await context.rds().send(new DeleteDBProxyCommand({ DBProxyName: name }));
}

interface TrustStatement {
  Principal?: { Service?: string | string[] } | string;
}

/** IAM returns trust policies URL-encoded; a policy that cannot be read trusts no service. */
export function readServicePrincipals(encodedPolicy: string | undefined): string[] {
  if (!encodedPolicy) return [];
  try {
    const policy = JSON.parse(decodeURIComponent(encodedPolicy)) as {
      Statement?: TrustStatement | TrustStatement[];
    };
    const statements = Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
    return statements.flatMap((statement) => {
      const principal = statement?.Principal;
      if (typeof principal !== 'object' || principal === null) return [];
      const service = principal.Service;
      if (service === undefined) return [];
      return Array.isArray(service) ? service : [service];
    });
  } catch {
    return [];
  }
}

function toServiceRoleDto(role: Role): ServiceRoleDto {
  return {
    name: role.RoleName ?? '',
    arn: role.Arn ?? '',
    servicePrincipals: readServicePrincipals(role.AssumeRolePolicyDocument),
    createdAt: toIsoString(role.CreateDate),
  };
}

/** Every role, for the proxy's "Use an existing service role" list. */
export async function listServiceRoles(context: RdsContext): Promise<ServiceRoleDto[]> {
  const roles: ServiceRoleDto[] = [];
  for await (const page of paginateListRoles({ client: context.iam() }, {})) {
    roles.push(...(page.Roles ?? []).map(toServiceRoleDto));
  }
  return roles;
}

function proxyNotFound(name: string): Error {
  return Object.assign(new Error(`DBProxy '${name}' not found.`), {
    name: 'DBProxyNotFoundFault',
    $metadata: { httpStatusCode: 404 },
  });
}
