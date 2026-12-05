import type { SelectProps } from '@cloudscape-design/components/select';

import { isAuroraEngine, isPostgresEngine } from '../rds-format';
import type { EngineVersion, OrderableInstanceClass, ServedEngine } from '../rds-types';
import type { KmsKeyOption } from './create-types';

/** The console's "Engine type" tiles. */
export const ENGINE_TYPE_LABELS: Record<ServedEngine, string> = {
  'aurora-mysql': 'Aurora (MySQL Compatible)',
  'aurora-postgresql': 'Aurora (PostgreSQL Compatible)',
  mysql: 'MySQL',
  postgres: 'PostgreSQL',
  mariadb: 'MariaDB',
};

const POSTGRES_PORT = 5432;
const MYSQL_PORT = 3306;

export function defaultPort(engine: string): number {
  return isPostgresEngine(engine) ? POSTGRES_PORT : MYSQL_PORT;
}

export function defaultMasterUsername(engine: string): string {
  return isPostgresEngine(engine) ? 'postgres' : 'admin';
}

interface StorageTypeText {
  label: string;
  description: string;
}

export const STORAGE_TYPES: Record<string, StorageTypeText> = {
  gp2: {
    label: 'General Purpose SSD (gp2)',
    description: 'Baseline performance determined by volume size',
  },
  gp3: {
    label: 'General Purpose SSD (gp3)',
    description: 'Performance scales independently from storage',
  },
  io1: { label: 'Provisioned IOPS SSD (io1)', description: 'Flexibility in provisioning I/O' },
  io2: {
    label: 'Provisioned IOPS SSD (io2)',
    description: 'Low latency, highly durable, I/O intensive storage',
  },
};

export function storageTypeLabel(storageType: string | null): string {
  if (!storageType) return '-';
  return STORAGE_TYPES[storageType]?.label ?? storageType;
}

export const AURORA_STORAGE_LABELS: Record<string, string> = {
  'aurora-iopt1': 'Aurora I/O-Optimized',
  aurora: 'Aurora Standard',
};

const LOG_EXPORT_LABELS: Record<string, string> = {
  audit: 'Audit log',
  error: 'Error log',
  general: 'General log',
  slowquery: 'Slow query log',
  postgresql: 'PostgreSQL log',
  upgrade: 'Upgrade log',
  'iam-db-auth-error': 'iam-db-auth-error log',
  instance: 'instance log',
};

export function logExportLabel(logType: string): string {
  return LOG_EXPORT_LABELS[logType] ?? `${logType} log`;
}

/** Log exports in the console's order: alphabetical by label, case-insensitive. */
export function sortedLogTypes(logTypes: readonly string[]): string[] {
  return [...logTypes].sort((left, right) =>
    logExportLabel(left).localeCompare(logExportLabel(right), undefined, { sensitivity: 'base' }),
  );
}

export type ClassFilter = 'standard' | 'memory' | 'compute' | 'burstable' | 'optimized-reads';

interface ClassFilterDefinition {
  label: string;
  /** The Aurora radios carry a description; the RDS ones do not. */
  description?: string;
  matches: (instanceClass: string) => boolean;
}

// Optimized Reads classes have local NVMe storage: db.r6gd, db.r6id, db.r8gd...
const OPTIMIZED_READS_CLASS = /^db\.r\d+[a-z]*d\./;

export const CLASS_FILTERS: Record<ClassFilter, ClassFilterDefinition> = {
  standard: {
    label: 'Standard classes (includes m classes)',
    matches: (instanceClass) => instanceClass.startsWith('db.m'),
  },
  memory: {
    label: 'Memory optimized classes (includes r classes)',
    description:
      'Instances accelerate performance for workloads that process large data sets in memory.',
    matches: (instanceClass) =>
      /^db\.[rxz]/.test(instanceClass) && !instanceClass.startsWith('db.serverless'),
  },
  compute: {
    label: 'Compute optimized classes (includes c classes)',
    matches: (instanceClass) => instanceClass.startsWith('db.c'),
  },
  burstable: {
    label: 'Burstable classes (includes t classes)',
    description:
      'Instances provide a baseline level of CPU performance with the ability to burst above the baseline.',
    matches: (instanceClass) => instanceClass.startsWith('db.t'),
  },
  'optimized-reads': {
    label: 'Optimized Reads classes',
    description:
      'Instances use local storage to automatically cache data evicted from database memory.',
    matches: (instanceClass) => OPTIMIZED_READS_CLASS.test(instanceClass),
  },
};

/** The class filters the console offers for an engine, in its order. */
export function classFiltersFor(engine: string): ClassFilter[] {
  return isAuroraEngine(engine)
    ? ['memory', 'burstable', 'optimized-reads']
    : ['standard', 'memory', 'compute', 'burstable'];
}

/** Aurora's Memory optimized list leaves the Optimized Reads classes to their own radio. */
export function classesForFilter(
  classes: readonly OrderableInstanceClass[],
  filter: ClassFilter,
  engine: string,
): OrderableInstanceClass[] {
  return classes.filter(({ instanceClass }) => {
    if (instanceClass === 'db.serverless') return false;
    if (
      filter === 'memory' &&
      isAuroraEngine(engine) &&
      OPTIMIZED_READS_CLASS.test(instanceClass)
    ) {
      return false;
    }
    return CLASS_FILTERS[filter].matches(instanceClass);
  });
}

/** The class each filter starts on, as the console does; the first listed otherwise. */
const PREFERRED_CLASSES: Record<ClassFilter, readonly string[]> = {
  standard: ['db.m5d.large', 'db.m6g.large', 'db.m5.large'],
  memory: ['db.r7g.large', 'db.r6g.large', 'db.r5.large'],
  compute: ['db.c6gd.large'],
  burstable: ['db.t4g.micro', 'db.t3.micro', 'db.t4g.medium', 'db.t3.medium'],
  'optimized-reads': [],
};

export function preferredClass(
  classes: readonly OrderableInstanceClass[],
  filter: ClassFilter,
): string {
  const names = classes.map((option) => option.instanceClass);
  return PREFERRED_CLASSES[filter].find((name) => names.includes(name)) ?? names[0] ?? '';
}

const VCPUS_BY_SIZE: Record<string, number> = {
  micro: 2,
  small: 2,
  medium: 2,
  large: 2,
  xlarge: 4,
  '2xlarge': 8,
  '4xlarge': 16,
  '8xlarge': 32,
  '12xlarge': 48,
  '16xlarge': 64,
  '24xlarge': 96,
  '32xlarge': 128,
};

const BURSTABLE_MEMORY_GIB: Record<string, number> = {
  micro: 1,
  small: 2,
  medium: 4,
  large: 8,
  xlarge: 16,
  '2xlarge': 32,
};

/** GiB of memory per vCPU by instance family prefix; the first match wins. */
const MEMORY_PER_VCPU: readonly [RegExp, number][] = [
  [/^x2i/, 32],
  [/^x2g/, 16],
  [/^[rz]/, 8],
  [/^m/, 4],
  [/^c/, 2],
];

/** vCPUs and memory of an instance class, from the EC2 sizes ("db.m5.large": 2, 8). */
export function instanceClassSpecs(
  instanceClass: string,
): { vcpus: number; memoryGib: number } | null {
  const [, family = '', size = ''] = instanceClass.split('.');
  const vcpus = VCPUS_BY_SIZE[size];
  if (!vcpus) return null;
  if (family.startsWith('t')) {
    const memoryGib = BURSTABLE_MEMORY_GIB[size];
    return memoryGib ? { vcpus, memoryGib } : null;
  }
  const perVcpu = MEMORY_PER_VCPU.find(([pattern]) => pattern.test(family))?.[1];
  return perVcpu ? { vcpus, memoryGib: vcpus * perVcpu } : null;
}

export function instanceClassOption(instanceClass: string): SelectProps.Option {
  const specs = instanceClassSpecs(instanceClass);
  return {
    value: instanceClass,
    label: instanceClass,
    tags: specs ? [`${specs.vcpus} vCPUs`, `${specs.memoryGib} GiB RAM`] : undefined,
  };
}

/** The version select's label: the emulator's description ("PostgreSQL 18.3"). */
export function engineVersionOption(version: EngineVersion): SelectProps.Option {
  return {
    value: version.version,
    label: version.description ?? version.version,
    labelTag: version.isDefault ? 'Default' : undefined,
  };
}

const DAYS_PER_MONTH = 31;
const FREE_TIER_RETENTION_DAYS = 7;
export const ADVANCED_RETENTION_DAYS = 465;
const TWO_YEARS_DAYS = 731;

/** Performance Insights retention: 7 days, months of 31 days, or 731 days for 24 months. */
export const RETENTION_OPTIONS: readonly SelectProps.Option[] = [
  { value: String(FREE_TIER_RETENTION_DAYS), label: '7 days (free tier)' },
  { value: String(DAYS_PER_MONTH), label: '1 month' },
  { value: String(3 * DAYS_PER_MONTH), label: '3 months' },
  { value: String(6 * DAYS_PER_MONTH), label: '6 months' },
  { value: String(12 * DAYS_PER_MONTH), label: '12 months' },
  { value: String(ADVANCED_RETENTION_DAYS), label: '15 months' },
  { value: String(TWO_YEARS_DAYS), label: '24 months' },
];

export const DEFAULT_RETENTION_DAYS = FREE_TIER_RETENTION_DAYS;

export function retentionLabel(days: number): string {
  return RETENTION_OPTIONS.find((option) => option.value === String(days))?.label ?? `${days} days`;
}

export const WEEK_DAYS: readonly SelectProps.Option[] = [
  { value: 'mon', label: 'Monday' },
  { value: 'tue', label: 'Tuesday' },
  { value: 'wed', label: 'Wednesday' },
  { value: 'thu', label: 'Thursday' },
  { value: 'fri', label: 'Friday' },
  { value: 'sat', label: 'Saturday' },
  { value: 'sun', label: 'Sunday' },
];

const HALF_HOUR = 0.5;
const MAX_WINDOW_HOURS = 3;

/** "0.5 hours" to "3 hours" in half hours, the console's Duration options. */
export const DURATION_OPTIONS: readonly SelectProps.Option[] = Array.from(
  { length: MAX_WINDOW_HOURS / HALF_HOUR },
  (_value, index) => {
    const hours = (index + 1) * HALF_HOUR;
    return { value: String(hours), label: `${hours} hours` };
  },
);

/** "aws/rds" or the key's first alias, else its id, as the console names keys. */
function kmsKeyLabel(key: KmsKeyOption): string {
  return key.aliases[0] ?? key.keyId;
}

/** The customer managed keys, plus the AWS managed one the field defaults to. */
export function kmsKeyOptions(
  keys: readonly KmsKeyOption[],
  defaultAlias: 'aws/rds' | 'aws/secretsmanager',
): SelectProps.Option[] {
  const defaultOption: SelectProps.Option =
    defaultAlias === 'aws/rds'
      ? { value: '', label: '(default) aws/rds' }
      : { value: '', label: 'aws/secretsmanager (default)' };
  return [
    defaultOption,
    ...keys
      .filter((key) => key.keyManager !== 'AWS')
      .map((key) => ({
        value: key.arn,
        label: kmsKeyLabel(key),
        description: key.description ?? undefined,
        tags: [key.keyId],
      })),
  ];
}

export function yesNo(value: boolean): string {
  return value ? 'Yes' : 'No';
}

export function enabledText(value: boolean): string {
  return value ? 'Enabled' : 'Not enabled';
}
