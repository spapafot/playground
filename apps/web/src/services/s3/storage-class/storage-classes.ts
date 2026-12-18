/** One row of the console's "Storage class" table, with its own texts. */
export interface StorageClassOption {
  id: string;
  name: string;
  designedFor: string;
  bucketType: string;
  availabilityZones: string;
  minStorageDuration: string;
  minBillableSize: string;
  monitoringFees: string;
  retrievalFees: string;
}

export const DEFAULT_STORAGE_CLASS = 'STANDARD';

const GENERAL_PURPOSE = 'General purpose';
const THREE_ZONES = '≥ 3';
const PER_GB_FEES = 'Per-GB fees apply';
const NONE = '-';

export const STORAGE_CLASSES: StorageClassOption[] = [
  {
    id: DEFAULT_STORAGE_CLASS,
    name: 'Standard',
    designedFor: 'Frequently accessed data (more than once a month) with milliseconds access',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: NONE,
    minBillableSize: NONE,
    monitoringFees: NONE,
    retrievalFees: NONE,
  },
  {
    id: 'INTELLIGENT_TIERING',
    name: 'Intelligent-Tiering',
    designedFor: 'Data with changing or unknown access patterns',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: NONE,
    minBillableSize: NONE,
    monitoringFees: 'Per-object fees apply for objects >= 128 KB',
    retrievalFees: NONE,
  },
  {
    id: 'STANDARD_IA',
    name: 'Standard-IA',
    designedFor: 'Infrequently accessed data (once a month) with milliseconds access',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: '30 days',
    minBillableSize: '128 KB',
    monitoringFees: NONE,
    retrievalFees: PER_GB_FEES,
  },
  {
    id: 'ONEZONE_IA',
    name: 'One Zone-IA',
    designedFor: 'Recreatable, infrequently accessed data (once a month) with milliseconds access',
    bucketType: 'General purpose or directory',
    availabilityZones: '1',
    minStorageDuration: '30 days',
    minBillableSize: '128 KB',
    monitoringFees: NONE,
    retrievalFees: PER_GB_FEES,
  },
  {
    id: 'GLACIER_IR',
    name: 'Glacier Instant Retrieval',
    designedFor:
      'Long-lived archive data accessed once a quarter with instant retrieval in milliseconds',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: '90 days',
    minBillableSize: '128 KB',
    monitoringFees: NONE,
    retrievalFees: PER_GB_FEES,
  },
  {
    id: 'GLACIER',
    name: 'Glacier Flexible Retrieval (formerly Glacier)',
    designedFor: 'Long-lived archive data accessed once a year with retrieval of minutes to hours',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: '90 days',
    minBillableSize: NONE,
    monitoringFees: NONE,
    retrievalFees: PER_GB_FEES,
  },
  {
    id: 'DEEP_ARCHIVE',
    name: 'Glacier Deep Archive',
    designedFor: 'Long-lived archive data accessed less than once a year with retrieval of hours',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: '180 days',
    minBillableSize: NONE,
    monitoringFees: NONE,
    retrievalFees: PER_GB_FEES,
  },
  {
    id: 'REDUCED_REDUNDANCY',
    name: 'Reduced redundancy',
    designedFor:
      'Noncritical, frequently accessed data with milliseconds access (not recommended as S3 ' +
      'Standard is more cost effective)',
    bucketType: GENERAL_PURPOSE,
    availabilityZones: THREE_ZONES,
    minStorageDuration: NONE,
    minBillableSize: NONE,
    monitoringFees: NONE,
    retrievalFees: PER_GB_FEES,
  },
];

/** Objects in these classes have to be restored before they can be read. */
const ARCHIVED_CLASSES = new Set(['GLACIER', 'DEEP_ARCHIVE']);

export function isArchived(storageClass: string | null): boolean {
  return ARCHIVED_CLASSES.has(storageClass ?? DEFAULT_STORAGE_CLASS);
}
