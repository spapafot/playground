const EMPTY_VALUE = '-';
const MINUTES_PER_HOUR = 60;

const KEY_STATE_LABELS: Record<string, string> = {
  Enabled: 'Enabled',
  Disabled: 'Disabled',
  PendingDeletion: 'Pending deletion',
  PendingImport: 'Pending import',
  PendingReplicaDeletion: 'Pending replica deletion',
  Unavailable: 'Unavailable',
  Creating: 'Creating',
  Updating: 'Updating',
};

const KEY_USAGE_LABELS: Record<string, string> = {
  ENCRYPT_DECRYPT: 'Encrypt and decrypt',
  SIGN_VERIFY: 'Sign and verify',
  GENERATE_VERIFY_MAC: 'Generate and verify MAC',
  KEY_AGREEMENT: 'Key agreement',
  ENCAPSULATE_DECAPSULATE: 'Encapsulate and decapsulate',
};

const ORIGIN_LABELS: Record<string, string> = {
  AWS_KMS: 'AWS KMS',
  EXTERNAL: 'External',
  AWS_CLOUDHSM: 'AWS CloudHSM',
  EXTERNAL_KEY_STORE: 'External key store',
};

const ROTATION_TYPE_LABELS: Record<string, string> = {
  AUTOMATIC: 'Automatic',
  ON_DEMAND: 'On-demand',
};

const KEY_MATERIAL_STATE_LABELS: Record<string, string> = {
  CURRENT: 'Current',
  NON_CURRENT: 'Not current',
  PENDING_ROTATION: 'Pending rotation',
  PENDING_MULTI_REGION_IMPORT_AND_ROTATION: 'Pending import and rotation',
};

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

export function formatKeyState(keyState: string): string {
  return KEY_STATE_LABELS[keyState] ?? (keyState || EMPTY_VALUE);
}

/** The console's two key types: HMAC keys are symmetric too. */
export function formatKeyType(keySpec: string): string {
  if (!keySpec) return EMPTY_VALUE;
  return keySpec === 'SYMMETRIC_DEFAULT' || keySpec.startsWith('HMAC_')
    ? 'Symmetric'
    : 'Asymmetric';
}

export function formatKeyUsage(keyUsage: string): string {
  return KEY_USAGE_LABELS[keyUsage] ?? (keyUsage || EMPTY_VALUE);
}

export function formatOrigin(origin: string): string {
  return ORIGIN_LABELS[origin] ?? (origin || EMPTY_VALUE);
}

/** General configuration's wording ("Single Region"); the create wizard says "Single-Region key". */
export function formatRegionality(multiRegion: boolean): string {
  return multiRegion ? 'Multi-Region' : 'Single Region';
}

export function formatRotationType(rotationType: string | null): string {
  if (!rotationType) return EMPTY_VALUE;
  return ROTATION_TYPE_LABELS[rotationType] ?? rotationType;
}

export function formatKeyMaterialState(state: string | null): string {
  if (!state) return EMPTY_VALUE;
  return KEY_MATERIAL_STATE_LABELS[state] ?? state;
}

export function formatAliases(aliases: readonly string[]): string {
  return aliases.length > 0 ? aliases.join(', ') : EMPTY_VALUE;
}

export function formatText(text: string | null | undefined): string {
  return text ? text : EMPTY_VALUE;
}

/** "GMT+2", "GMT+5:30", "GMT-3", "GMT" for UTC, as the KMS console writes the offset. */
function formatGmtOffset(date: Date): string {
  // getTimezoneOffset is positive west of UTC, the opposite of the usual notation
  const offsetMinutes = -date.getTimezoneOffset();
  if (offsetMinutes === 0) return 'GMT';
  const sign = offsetMinutes < 0 ? '-' : '+';
  const absoluteMinutes = Math.abs(offsetMinutes);
  const hours = Math.floor(absoluteMinutes / MINUTES_PER_HOUR);
  const minutes = absoluteMinutes % MINUTES_PER_HOUR;
  return minutes === 0
    ? `GMT${sign}${hours}`
    : `GMT${sign}${hours}:${String(minutes).padStart(2, '0')}`;
}

/** The key page's format: "Nov 14, 2026 13:25 GMT+2", in local time. */
export function formatKmsDateTime(isoDate: string | null | undefined): string {
  if (!isoDate) return EMPTY_VALUE;
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return EMPTY_VALUE;
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  const month = MONTH_NAMES[date.getMonth()] ?? '';
  return `${month} ${date.getDate()}, ${date.getFullYear()} ${hours}:${minutes} ${formatGmtOffset(date)}`;
}

export function formatDays(days: number | null): string {
  if (days === null) return EMPTY_VALUE;
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}
