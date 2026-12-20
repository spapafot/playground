import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';

import type {
  BillingMode,
  KeyAttribute,
  KeyType,
  ProjectionType,
  TableClass,
  TableStatus,
  TableSummary,
  TtlStatus,
} from './dynamodb-types';

const BYTES_PER_KILOBYTE = 1000;
const MINUTES_PER_HOUR = 60;
const SIZE_UNITS = ['kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

const utcDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});

const utcTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
  timeZone: 'UTC',
});

/**
 * "December 19, 2026, 09:04:39 (UTC)": for forms whose times are typed in UTC, so what they show
 * reads the same way as what the user enters.
 */
export function formatUtcDateTime(isoDate: string | null): string {
  const date = isoDate ? new Date(isoDate) : null;
  if (!date || Number.isNaN(date.getTime())) {
    return EMPTY_VALUE;
  }
  return `${utcDateFormatter.format(date)}, ${utcTimeFormatter.format(date)} (UTC)`;
}

// The emulator stops one import or bulk put at this much source data; DynamoDB has no such limit
const MAX_SOURCE_ITEMS = 100_000;
const MAX_SOURCE_MEBIBYTES = 128;

/** Help text for the S3 source of an import or a bulk put. */
export function sourceLimitText(operation: 'import' | 'bulk put'): string {
  return `The emulator reads at most ${MAX_SOURCE_ITEMS.toLocaleString('en-US')} items and ${MAX_SOURCE_MEBIBYTES} MiB of files per ${operation}.`;
}

export const KEY_TYPE_LABELS: Record<KeyType, string> = {
  S: 'String',
  N: 'Number',
  B: 'Binary',
};

const TABLE_CLASS_LABELS: Record<TableClass, string> = {
  STANDARD: 'Standard',
  STANDARD_INFREQUENT_ACCESS: 'Standard-IA',
};

const PROJECTION_LABELS: Record<ProjectionType, string> = {
  ALL: 'All',
  KEYS_ONLY: 'Keys only',
  INCLUDE: 'Include',
};

export interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  text: string;
}

const TABLE_STATUS_DISPLAY: Record<TableStatus, StatusDisplay> = {
  ACTIVE: { type: 'success', text: 'Active' },
  CREATING: { type: 'in-progress', text: 'Creating' },
  UPDATING: { type: 'in-progress', text: 'Updating' },
  DELETING: { type: 'in-progress', text: 'Deleting' },
  INACCESSIBLE_ENCRYPTION_CREDENTIALS: {
    type: 'error',
    text: 'Inaccessible encryption credentials',
  },
  ARCHIVING: { type: 'in-progress', text: 'Archiving' },
  ARCHIVED: { type: 'stopped', text: 'Archived' },
};

const TTL_STATUS_DISPLAY: Record<TtlStatus, StatusDisplay> = {
  ENABLED: { type: 'success', text: 'On' },
  ENABLING: { type: 'in-progress', text: 'Turning on' },
  DISABLING: { type: 'in-progress', text: 'Turning off' },
  DISABLED: { type: 'stopped', text: 'Off' },
};

const ON_DISPLAY: StatusDisplay = { type: 'success', text: 'On' };
const OFF_DISPLAY: StatusDisplay = { type: 'stopped', text: 'Off' };

const numberFormatter = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
const countFormatter = new Intl.NumberFormat('en-US');

const lastUpdatedDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'long',
  day: 'numeric',
});

/** The Tables list form: "pk (S)". */
export function formatKeyShort(key: KeyAttribute | null): string {
  return key ? `${key.name} (${key.type})` : '-';
}

/** The table page form: "pk (String)". */
export function formatKeyLong(key: KeyAttribute | null): string {
  return key ? `${key.name} (${KEY_TYPE_LABELS[key.type]})` : '-';
}

/** Spelled out like the console: "403 bytes", "440.8 kilobytes", "1 megabyte". */
export function formatSize(bytes: number): string {
  if (bytes < BYTES_PER_KILOBYTE) {
    return `${countFormatter.format(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`;
  }
  let value = bytes / BYTES_PER_KILOBYTE;
  let unitIndex = 0;
  while (value >= BYTES_PER_KILOBYTE && unitIndex < SIZE_UNITS.length - 1) {
    value /= BYTES_PER_KILOBYTE;
    unitIndex += 1;
  }
  const formatted = numberFormatter.format(value);
  const unit = SIZE_UNITS[unitIndex] ?? 'kilobyte';
  return `${formatted} ${formatted === '1' ? unit : `${unit}s`}`;
}

/** Thousands separators, as the console shows item counts: "12,000". */
export function formatCount(count: number): string {
  return countFormatter.format(count);
}

export function formatBillingMode(billingMode: BillingMode): string {
  return billingMode === 'PROVISIONED' ? 'Provisioned' : 'On-demand';
}

/** The Tables list capacity columns: "On-demand" or "Provisioned (5)". */
export function formatCapacityMode(table: TableSummary, units: number | null): string {
  if (table.billingMode !== 'PROVISIONED') {
    return 'On-demand';
  }
  return `Provisioned (${units ?? 0})`;
}

/** "Standard" or "Standard-IA", as the Tables list shows it. */
export function formatTableClassShort(tableClass: TableClass): string {
  return TABLE_CLASS_LABELS[tableClass];
}

/** "DynamoDB Standard" or "DynamoDB Standard-IA", as the table page shows it. */
export function formatTableClass(tableClass: TableClass): string {
  return `DynamoDB ${TABLE_CLASS_LABELS[tableClass]}`;
}

export function formatProjection(
  projectionType: ProjectionType,
  nonKeyAttributes: string[],
): string {
  const label = PROJECTION_LABELS[projectionType];
  return projectionType === 'INCLUDE' && nonKeyAttributes.length > 0
    ? `${label}: ${nonKeyAttributes.join(', ')}`
    : label;
}

export function getTableStatusDisplay(status: TableStatus): StatusDisplay {
  return TABLE_STATUS_DISPLAY[status] ?? { type: 'info', text: status };
}

export function getTtlStatusDisplay(status: TtlStatus): StatusDisplay {
  return TTL_STATUS_DISPLAY[status] ?? { type: 'info', text: status };
}

export function getOnOffDisplay(isOn: boolean): StatusDisplay {
  return isOn ? ON_DISPLAY : OFF_DISPLAY;
}

/** "UTC+2:00", the offset style of the console's "Last updated" text. */
function formatShortOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation.
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / MINUTES_PER_HOUR);
  const minutes = String(absoluteMinutes % MINUTES_PER_HOUR).padStart(2, '0');
  return `UTC${sign}${hours}:${minutes}`;
}

/** "November 14, 2026, 11:58 (UTC+2:00)": the console's "Last updated" time, without seconds. */
export function formatLastUpdated(timestamp: number): string {
  const date = new Date(timestamp);
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${lastUpdatedDateFormatter.format(date)}, ${hours}:${minutes} (${formatShortOffset(date)})`;
}
