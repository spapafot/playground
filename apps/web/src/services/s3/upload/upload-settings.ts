import { type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { getAccountGrantErrors, hasPublicGrant } from '../acl/acl-grants';
import {
  BUCKET_DEFAULT_ENCRYPTION,
  isObjectEncryptionValid,
  type ObjectEncryptionDraft,
  toObjectEncryption,
} from '../encryption/object-encryption';
import type { EncryptionSettings } from '../encryption/encryption-draft';
import {
  hasMetadataErrors,
  type MetadataDraft,
  type ObjectMetadata,
  toObjectMetadata,
} from '../metadata/metadata-draft';
import { DIRECTORY_STORAGE_CLASS } from '../directory-buckets/directory-bucket-objects';
import type { AclGrant, TagMap } from '../s3-types';
import { DEFAULT_STORAGE_CLASS } from '../storage-class/storage-classes';
import type { UploadItem } from './upload-items';

export const CHECKSUM_FUNCTIONS = ['CRC64NVME', 'CRC32', 'CRC32C', 'SHA1', 'SHA256'] as const;
export type ChecksumFunction = (typeof CHECKSUM_FUNCTIONS)[number];
export const RECOMMENDED_CHECKSUM: ChecksumFunction = 'CRC64NVME';

/** Larger files are uploaded in parts, and S3 has no checksum of the whole to compare then. */
const SINGLE_REQUEST_LIMIT_BYTES = 16 * 1024 * 1024;
const MAX_CHECKSUM_LENGTH = 128;
const BASE64 = /^[A-Za-z0-9/+=]+$/;

export const CHECKSUM_VALUE_CONSTRAINT =
  'The precalculated value must be a Base64 encoded string. It must not exceed 128 characters, ' +
  'and can contain only letters (a-z, A-Z), numbers (0-9), forward slash (/), plus (+), or ' +
  'equals (=).';

const OWNER_GRANT: AclGrant = {
  grantee: 'owner',
  canonicalId: null,
  permissions: ['READ', 'READ_ACP', 'WRITE_ACP'],
};
const PUBLIC_READ_GRANT: AclGrant = {
  grantee: 'everyone',
  canonicalId: null,
  permissions: ['READ'],
};

/** Who may access the uploaded objects, in a bucket with ACLs enabled. */
export type UploadAccess = 'private' | 'public-read' | 'individual';

/** The Permissions and Properties sections of the Upload page while they are edited. */
export interface UploadSettingsDraft {
  access: UploadAccess;
  /** Used with "individual" only. */
  grants: AclGrant[];
  isPublicAcknowledged: boolean;
  storageClass: string;
  encryption: ObjectEncryptionDraft;
  checksumFunction: ChecksumFunction;
  precalculatedValue: string;
  tags: TagDraft[];
  metadata: MetadataDraft[];
}

/** What the API takes next to the file. */
export interface UploadSettings {
  storageClass: string;
  encryption: EncryptionSettings | null;
  checksum: { algorithm: ChecksumFunction; value: string | null };
  tags: TagMap;
  metadata: ObjectMetadata;
  grants: AclGrant[] | null;
}

export const DEFAULT_UPLOAD_SETTINGS: UploadSettingsDraft = {
  access: 'private',
  grants: [OWNER_GRANT],
  isPublicAcknowledged: false,
  storageClass: DEFAULT_STORAGE_CLASS,
  encryption: BUCKET_DEFAULT_ENCRYPTION,
  checksumFunction: RECOMMENDED_CHECKSUM,
  precalculatedValue: '',
  tags: [],
  metadata: [],
};

/** A directory bucket stores every object in its own storage class. */
export const DIRECTORY_BUCKET_UPLOAD_SETTINGS: UploadSettingsDraft = {
  ...DEFAULT_UPLOAD_SETTINGS,
  storageClass: DIRECTORY_STORAGE_CLASS,
};

/** Null leaves the objects with the private ACL that S3 gives them. */
export function toUploadGrants({ access, grants }: UploadSettingsDraft): AclGrant[] | null {
  if (access === 'private') return null;
  return access === 'public-read' ? [OWNER_GRANT, PUBLIC_READ_GRANT] : grants;
}

export function toUploadSettings(draft: UploadSettingsDraft): UploadSettings {
  return {
    storageClass: draft.storageClass,
    encryption: toObjectEncryption(draft.encryption),
    checksum: {
      algorithm: draft.checksumFunction,
      value: draft.precalculatedValue.trim() || null,
    },
    tags: toTagMap(draft.tags),
    metadata: toObjectMetadata(draft.metadata),
    grants: toUploadGrants(draft),
  };
}

export function needsPublicAcknowledgement(draft: UploadSettingsDraft): boolean {
  return hasPublicGrant(toUploadGrants(draft) ?? []) && !draft.isPublicAcknowledged;
}

export function arePermissionsValid(draft: UploadSettingsDraft): boolean {
  const accountErrors = getAccountGrantErrors(toUploadGrants(draft) ?? []);
  return !needsPublicAcknowledgement(draft) && accountErrors.every((error) => error === null);
}

export function getChecksumValueError(
  { precalculatedValue }: UploadSettingsDraft,
  items: UploadItem[],
): string | undefined {
  const value = precalculatedValue.trim();
  if (!value) return undefined;
  // The field's constraint text states the rule, so the errors say only what is wrong
  if (value.length > MAX_CHECKSUM_LENGTH) {
    return `The value has ${value.length} characters. Enter at most ${MAX_CHECKSUM_LENGTH}.`;
  }
  if (!BASE64.test(value)) return "The value has characters that Base64 doesn't use.";
  const [item, ...otherItems] = items;
  const isSingleRequest = item !== undefined && item.file.size < SINGLE_REQUEST_LIMIT_BYTES;
  return otherItems.length > 0 || !isSingleRequest
    ? 'A precalculated value works for an upload of one file smaller than 16 MB.'
    : undefined;
}

export function arePropertiesValid(draft: UploadSettingsDraft, items: UploadItem[]): boolean {
  return (
    isObjectEncryptionValid(draft.encryption) &&
    getChecksumValueError(draft, items) === undefined &&
    validateTags(draft.tags).every((error) => error === null) &&
    !hasMetadataErrors(draft.metadata)
  );
}
