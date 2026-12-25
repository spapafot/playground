import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { formatPort } from '../rds-format';
import type { Endpoint } from '../rds-types';
import type { ClientPasswordAuthType, IamAuthMode, ProxyEngineFamily } from './connections-types';

const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_HOUR = 60;
const ARN_ACCOUNT_INDEX = 4;
const ARN_SERVICE_INDEX = 2;

// RDS identifiers: a letter first, then letters, digits and single hyphens
const IDENTIFIER_PATTERN = /^[A-Za-z](?:-?[A-Za-z0-9])*$/;

export const ENGINE_FAMILY_LABELS: Record<ProxyEngineFamily, string> = {
  MYSQL: 'MariaDB and MySQL',
  POSTGRESQL: 'PostgreSQL',
};

export const CLIENT_AUTH_LABELS: Record<ClientPasswordAuthType, string> = {
  POSTGRES_SCRAM_SHA_256: 'SCRAM SHA 256',
  POSTGRES_MD5: 'MD5',
  MYSQL_NATIVE_PASSWORD: 'MySQL Native Password',
  MYSQL_CACHING_SHA2_PASSWORD: 'MySQL Caching SHA2 Password',
};

export const CLIENT_AUTH_TYPES_BY_FAMILY: Record<ProxyEngineFamily, ClientPasswordAuthType[]> = {
  POSTGRESQL: ['POSTGRES_SCRAM_SHA_256', 'POSTGRES_MD5'],
  MYSQL: ['MYSQL_NATIVE_PASSWORD', 'MYSQL_CACHING_SHA2_PASSWORD'],
};

export const IAM_AUTH_LABELS: Record<IamAuthMode, string> = {
  DISABLED: 'Not allowed',
  REQUIRED: 'Required',
};

/** The database engines a proxy of each family can front. */
export const ENGINES_BY_FAMILY: Record<ProxyEngineFamily, readonly string[]> = {
  POSTGRESQL: ['postgres', 'aurora-postgresql'],
  MYSQL: ['mysql', 'mariadb', 'aurora-mysql'],
};

function labelOf<Key extends string>(labels: Record<Key, string>, value: string | null): string {
  if (!value) return EMPTY_VALUE;
  return value in labels ? labels[value as Key] : value;
}

export function formatEngineFamily(family: string): string {
  if (family === 'SQLSERVER') return 'SQL Server';
  return labelOf(ENGINE_FAMILY_LABELS, family);
}

export function formatClientAuthType(type: string | null): string {
  return labelOf(CLIENT_AUTH_LABELS, type);
}

export function formatIamAuth(mode: string | null): string {
  return labelOf(IAM_AUTH_LABELS, mode);
}

const TARGET_TYPE_LABELS: Record<string, string> = {
  RDS_INSTANCE: 'RDS instance',
  TRACKED_CLUSTER: 'Aurora cluster',
  RDS_SERVERLESS_ENDPOINT: 'Serverless endpoint',
};

const TARGET_ROLE_LABELS: Record<string, string> = {
  READ_WRITE: 'Read/write',
  READ_ONLY: 'Read only',
  UNKNOWN: 'Unknown',
};

export function formatTargetType(type: string | null): string {
  return labelOf(TARGET_TYPE_LABELS, type);
}

/** The address that a client dials, such as "127.0.0.1:9318". */
export function formatEndpoint({ address, port }: Endpoint): string {
  return `${address}:${formatPort(port)}`;
}

export function formatTargetRole(role: string | null): string {
  return labelOf(TARGET_ROLE_LABELS, role);
}

/** "AVAILABLE" → "Available", "AUTH_FAILURE" → "Auth failure". */
export function formatConstant(value: string | null): string {
  if (!value) return EMPTY_VALUE;
  const words = value.toLowerCase().replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

export function targetStateIndicator(state: string | null): StatusIndicatorProps.Type {
  if (state === 'AVAILABLE') return 'success';
  if (state === 'UNAVAILABLE') return 'error';
  return 'in-progress';
}

/** 1800 → "30 minutes", 5400 → "1 hour 30 minutes". */
export function formatTimeout(seconds: number | null): string {
  if (seconds === null) return EMPTY_VALUE;
  const totalMinutes = Math.floor(seconds / SECONDS_PER_MINUTE);
  const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
  const minutes = totalMinutes % MINUTES_PER_HOUR;
  const remainingSeconds = seconds % SECONDS_PER_MINUTE;
  const parts = [
    hours > 0 ? `${hours} ${hours === 1 ? 'hour' : 'hours'}` : null,
    minutes > 0 ? `${minutes} ${minutes === 1 ? 'minute' : 'minutes'}` : null,
    remainingSeconds > 0 ? `${remainingSeconds} seconds` : null,
  ];
  return parts.filter(Boolean).join(' ') || '0 seconds';
}

export function formatEnabled(value: boolean): string {
  return value ? 'Enabled' : 'Disabled';
}

/** The account of an ARN ("arn:aws:redshift:us-east-1:<account>:..."). */
export function arnAccount(arn: string | null): string {
  return arn?.split(':')[ARN_ACCOUNT_INDEX] || EMPTY_VALUE;
}

/** The last part of an RDS or IAM ARN: the resource name. */
export function arnResourceName(arn: string | null): string {
  if (!arn) return EMPTY_VALUE;
  return arn.split(/[:/]/).pop() || arn;
}

/** "Amazon Redshift Serverless" or "Amazon Redshift" for a zero-ETL target ARN. */
export function formatDestinationType(arn: string | null): string {
  const service = arn?.split(':')[ARN_SERVICE_INDEX];
  if (service === 'redshift-serverless') return 'Amazon Redshift Serverless';
  if (service === 'redshift') return 'Amazon Redshift';
  return service || EMPTY_VALUE;
}

/** The console's identifier rule message, or null when the name is valid. */
export function identifierError(value: string, maxLength: number, label: string): string | null {
  if (!value) return `Enter a ${label}.`;
  if (value.length > maxLength) return `The ${label} can have at most ${maxLength} characters.`;
  if (!IDENTIFIER_PATTERN.test(value)) {
    return `The ${label} must start with a letter and contain only letters, digits and single hyphens, and can't end with a hyphen.`;
  }
  return null;
}

/** The engines a zero-ETL integration can replicate from; MariaDB is not one. */
const INTEGRATION_SOURCE_ENGINES = new Set([
  'aurora-mysql',
  'aurora-postgresql',
  'mysql',
  'postgres',
]);

/** Whether a DB cluster or instance can be a source; an Aurora member replicates with its cluster. */
export function isIntegrationSource(database: {
  engine: string;
  clusterId?: string | null;
}): boolean {
  return !database.clusterId && INTEGRATION_SOURCE_ENGINES.has(database.engine);
}
