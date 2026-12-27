/**
 * The shapes the connections area's API answers (apps/api/src/services/rds/connections).
 * Dates are ISO strings; a missing value is null.
 */
import type { Endpoint, Tag } from '../rds-types';

export interface Secret {
  arn: string;
  name: string;
  description: string | null;
  /** "rds" for the master user secrets RDS manages. */
  owningService: string | null;
  /** The DB instance or cluster whose managed master user secret this is. */
  primaryResourceArn: string | null;
  createdAt: string | null;
}

export type CellValue = string | number | boolean | null;

export interface StatementResult {
  columns: { name: string; typeName: string | null }[];
  /** Null for statements without a result set (DDL, DML). */
  records: CellValue[][] | null;
  numberOfRecordsUpdated: number;
  durationMs: number;
}

export interface RunStatementInput {
  clusterArn: string;
  secretArn: string;
  database?: string;
  sql: string;
}

export type ProxyEngineFamily = 'POSTGRESQL' | 'MYSQL';
export type ClientPasswordAuthType =
  | 'POSTGRES_SCRAM_SHA_256'
  | 'POSTGRES_MD5'
  | 'MYSQL_NATIVE_PASSWORD'
  | 'MYSQL_CACHING_SHA2_PASSWORD';
export type IamAuthMode = 'DISABLED' | 'REQUIRED';

export interface ProxyAuth {
  secretArn: string | null;
  authScheme: string | null;
  iamAuth: string | null;
  clientPasswordAuthType: string | null;
  description: string | null;
}

export interface Proxy {
  name: string;
  arn: string;
  status: string;
  engineFamily: string;
  endpoint: Endpoint | null;
  vpcId: string | null;
  subnetIds: string[];
  securityGroupIds: string[];
  roleArn: string | null;
  requireTls: boolean;
  /** Seconds. */
  idleClientTimeout: number | null;
  debugLogging: boolean;
  auth: ProxyAuth[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ProxyTargetGroup {
  name: string;
  arn: string | null;
  status: string | null;
  isDefault: boolean;
  maxConnectionsPercent: number | null;
  maxIdleConnectionsPercent: number | null;
  connectionBorrowTimeout: number | null;
  initQuery: string | null;
  sessionPinningFilters: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ProxyTarget {
  targetArn: string | null;
  rdsResourceId: string | null;
  trackedClusterId: string | null;
  type: string | null;
  role: string | null;
  endpoint: Endpoint | null;
  state: string | null;
  reason: string | null;
  description: string | null;
}

export type ProxyEndpointRole = 'READ_WRITE' | 'READ_ONLY';

export interface ProxyEndpoint {
  name: string;
  arn: string;
  proxyName: string;
  status: string;
  targetRole: string | null;
  /** The one that RDS made with the proxy. It can be neither changed nor deleted. */
  isDefault: boolean;
  endpoint: Endpoint | null;
  vpcId: string | null;
  subnetIds: string[];
  securityGroupIds: string[];
  createdAt: string | null;
}

export interface CreateProxyEndpointInput {
  name: string;
  targetRole: ProxyEndpointRole;
  subnetIds: string[];
  securityGroupIds: string[];
}

export interface ModifyProxyEndpointInput {
  newName?: string;
  securityGroupIds?: string[];
  /** The API applies the difference of the two lists. */
  loaded?: { securityGroupIds: string[] };
}

export interface ConnectionPoolInput {
  maxConnectionsPercent?: number;
  maxIdleConnectionsPercent?: number;
  connectionBorrowTimeout?: number;
  initQuery?: string;
}

export interface ProxyAuthInput {
  secretArns: string[];
  clientPasswordAuthType: ClientPasswordAuthType;
  iamAuth: IamAuthMode;
}

export interface CreateProxyInput extends ProxyAuthInput {
  name: string;
  engineFamily: ProxyEngineFamily;
  idleClientTimeout: number;
  requireTls: boolean;
  debugLogging: boolean;
  role: { mode: 'new'; roleName: string } | { mode: 'existing'; roleArn: string };
  subnetIds: string[];
  securityGroupIds: string[];
  target: { kind: 'instance' | 'cluster'; id: string };
  connectionPool: ConnectionPoolInput;
  tags: Tag[];
}

export interface ModifyProxyInput {
  newName?: string;
  idleClientTimeout?: number;
  requireTls?: boolean;
  debugLogging?: boolean;
  roleArn?: string;
  securityGroupIds?: string[];
  /** Only the changed authentication settings. */
  auth?: Partial<ProxyAuthInput>;
  /** The changed settings of the default target group. */
  connectionPool?: ConnectionPoolInput;
  /** What the form was opened with. */
  loaded?: {
    /** The API applies the difference of the two lists. */
    secretArns: string[];
    securityGroupIds: string[];
    /** The API compares them when a save changes one of the two. */
    poolShares: Pick<ProxyTargetGroup, 'maxConnectionsPercent' | 'maxIdleConnectionsPercent'>;
  };
}

export interface MetricSeries {
  id: string;
  label: string;
  points: { timestamp: string; value: number }[];
}

export type TopDimensionGroup = 'db.sql_tokenized' | 'db.wait_event';

export interface DimensionKey {
  dimensions: Record<string, string>;
  total: number;
}

export interface InsightsWindow {
  startTime: Date;
  endTime: Date;
  periodSeconds: number;
}

export interface Integration {
  name: string;
  arn: string;
  status: string;
  description: string | null;
  sourceArn: string | null;
  targetArn: string | null;
  createdAt: string | null;
  dataFilter: string | null;
  /** Null for the AWS owned key. */
  kmsKeyId: string | null;
  encryptionContext: Record<string, string>;
  errors: { code: string | null; message: string | null }[];
  tags: Tag[];
}

export interface CreateIntegrationInput {
  name: string;
  description?: string;
  sourceArn: string;
  targetArn: string;
  dataFilter?: string;
  kmsKeyId?: string;
  /** Only together with a key. */
  encryptionContext?: Record<string, string>;
  tags: Tag[];
}

export interface ModifyIntegrationInput {
  newName?: string;
  description?: string;
  dataFilter?: string;
  /** What the form was opened with: the API compares it when the filter is changed. */
  loaded?: { dataFilter: string | null };
}
