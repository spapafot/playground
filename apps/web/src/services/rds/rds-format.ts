import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';
import type { Endpoint, ServedEngine } from './rds-types';

/** The console's engine names in lists and details ("Engine" column). */
const ENGINE_NAMES: Record<string, string> = {
  'aurora-postgresql': 'Aurora PostgreSQL',
  'aurora-mysql': 'Aurora MySQL',
  postgres: 'PostgreSQL',
  mysql: 'MySQL Community',
  mariadb: 'MariaDB',
  'oracle-ee': 'Oracle Enterprise Edition',
  'oracle-se2': 'Oracle Standard Edition Two',
  'sqlserver-ee': 'SQL Server Enterprise Edition',
  'sqlserver-se': 'SQL Server Standard Edition',
  'sqlserver-ex': 'SQL Server Express Edition',
  'sqlserver-web': 'SQL Server Web Edition',
};

/** The engines the create form offers, in the console's engine options order. */
export const SERVED_ENGINES: readonly ServedEngine[] = [
  'aurora-mysql',
  'aurora-postgresql',
  'mysql',
  'postgres',
  'mariadb',
];

export function isAuroraEngine(engine: string): boolean {
  return engine.startsWith('aurora');
}

export function isPostgresEngine(engine: string): boolean {
  return engine === 'postgres' || engine === 'aurora-postgresql';
}

export function formatEngine(engine: string): string {
  return ENGINE_NAMES[engine] ?? engine;
}

/**
 * The console capitalises the first letter of the API status and keeps the hyphens:
 * "available" → "Available", "backing-up" → "Backing-up", "failing-over" → "Failing-over".
 */
export function formatStatus(status: string): string {
  if (!status) return EMPTY_VALUE;
  return status.charAt(0).toUpperCase() + status.slice(1);
}

const SUCCESS_STATUSES = new Set([
  'available',
  'active',
  'complete',
  'in-sync',
  'ACTIVE',
  'COMPLETE',
]);
const STOPPED_STATUSES = new Set([
  'stopped',
  'retained',
  'inactive',
  'CANCELED',
  'cancelled',
  'expired',
  'retired',
  'deleted',
]);
const ERROR_STATUSES = new Set([
  'failed',
  'payment-failed',
  'incompatible-parameters',
  'incompatible-network',
  'incompatible-restore',
  'inaccessible-encryption-credentials',
  'storage-full',
  'FAILED',
]);

/** The status indicator type for an RDS status: green when ready, grey when stopped. */
export function statusIndicatorType(status: string): StatusIndicatorProps.Type {
  if (SUCCESS_STATUSES.has(status)) return 'success';
  if (STOPPED_STATUSES.has(status)) return 'stopped';
  if (ERROR_STATUSES.has(status)) return 'error';
  return 'in-progress';
}

/** "127.0.0.1" and "9300" as the console shows them; "-" when the emulator has none yet. */
export function formatEndpointAddress(endpoint: Endpoint | null): string {
  return endpoint?.address ?? EMPTY_VALUE;
}

export function formatPort(port: number | null | undefined): string {
  return port === null || port === undefined ? EMPTY_VALUE : String(port);
}

/** "20 GiB"; Aurora reports no allocated storage. */
export function formatStorage(gibibytes: number | null): string {
  return gibibytes === null ? EMPTY_VALUE : `${gibibytes} GiB`;
}
