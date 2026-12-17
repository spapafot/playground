import { DEFAULT_ACCOUNT_ID, DEFAULT_REGION } from '../../../config';
import { fromTagMap, type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import {
  DEFAULT_ENCRYPTION_DRAFT,
  type EncryptionDraft,
  getKmsKeyError,
  toEncryptionDraft,
  toEncryptionSettings,
} from '../encryption/encryption-draft';
import { ACLS_DISABLED_OWNERSHIP } from '../permissions/object-ownership';
import {
  BLOCK_EVERYTHING,
  BLOCK_NOTHING,
  blocksAllPublicAccess,
} from '../permissions/public-access-settings';
import type {
  BucketNamespace,
  BucketPermissions,
  BucketProperties,
  CreateBucketInput,
  ObjectOwnership,
  PublicAccessBlock,
  Section,
} from '../s3-types';
import { validateBucketName } from './bucket-name-validation';

/** S3 takes a name in the account Regional namespace only with this end. */
export const REGIONAL_NAME_SUFFIX = `-${DEFAULT_ACCOUNT_ID}-${DEFAULT_REGION}-an`;
const AWS_TAG_PREFIX = 'aws:';

/** The Create bucket form while it is edited. */
export interface BucketDraft {
  namespace: BucketNamespace;
  /** Without the suffix of the account Regional namespace. */
  name: string;
  ownership: ObjectOwnership;
  publicAccessBlock: PublicAccessBlock;
  isPublicAccessAcknowledged: boolean;
  versioning: boolean;
  tags: TagDraft[];
  encryption: EncryptionDraft;
  objectLock: boolean;
}

export const NEW_BUCKET: BucketDraft = {
  namespace: 'global',
  name: '',
  ownership: ACLS_DISABLED_OWNERSHIP,
  publicAccessBlock: BLOCK_EVERYTHING,
  isPublicAccessAcknowledged: false,
  versioning: false,
  tags: [],
  encryption: DEFAULT_ENCRYPTION_DRAFT,
  objectLock: false,
};

export function getFullBucketName({ namespace, name }: BucketDraft): string {
  return namespace === 'account-regional' ? `${name}${REGIONAL_NAME_SUFFIX}` : name;
}

/** The rule the name breaks, or null. An empty prefix counts as an empty name. */
export function getBucketNameError(draft: BucketDraft): string | null {
  return validateBucketName(draft.name === '' ? '' : getFullBucketName(draft));
}

export function needsPublicAccessAcknowledgement(draft: BucketDraft): boolean {
  return !blocksAllPublicAccess(draft.publicAccessBlock) && !draft.isPublicAccessAcknowledged;
}

export function isBucketDraftValid(draft: BucketDraft): boolean {
  return (
    getBucketNameError(draft) === null &&
    validateTags(draft.tags).every((error) => error === null) &&
    !needsPublicAccessAcknowledgement(draft) &&
    getKmsKeyError(draft.encryption) === undefined
  );
}

export function toCreateBucketInput(draft: BucketDraft): CreateBucketInput {
  return {
    name: getFullBucketName(draft),
    namespace: draft.namespace,
    ownership: draft.ownership,
    publicAccessBlock: draft.publicAccessBlock,
    // Object Lock works only in versioned buckets
    versioning: draft.versioning || draft.objectLock,
    objectLock: draft.objectLock,
    encryption: toEncryptionSettings(draft.encryption),
    ...(draft.tags.length > 0 ? { tags: toTagMap(draft.tags) } : {}),
  };
}

type CopiedSettings = Omit<BucketDraft, 'namespace' | 'name' | 'isPublicAccessAcknowledged'>;

/** The settings of an existing bucket. Those that could not be read keep the form's value. */
export function copyBucketSettings(
  draft: BucketDraft,
  properties: BucketProperties,
  permissions: BucketPermissions,
): BucketDraft {
  function read<Value, Copied>(
    section: Section<Value>,
    convert: (value: Value) => Copied,
    fallback: Copied,
  ): Copied {
    return section.status === 'ok' ? convert(section.value) : fallback;
  }
  const copied: CopiedSettings = {
    ownership: read(
      permissions.ownership,
      (ownership) => ownership ?? ACLS_DISABLED_OWNERSHIP,
      draft.ownership,
    ),
    publicAccessBlock: read(
      permissions.publicAccessBlock,
      (settings) => settings ?? BLOCK_NOTHING,
      draft.publicAccessBlock,
    ),
    versioning: read(properties.versioning, ({ status }) => status === 'Enabled', draft.versioning),
    // Tags with this prefix belong to AWS and can't be set by hand
    tags: read(
      properties.tags,
      (tags) => fromTagMap(tags).filter(({ key }) => !key.startsWith(AWS_TAG_PREFIX)),
      draft.tags,
    ),
    encryption: read(properties.encryption, toEncryptionDraft, draft.encryption),
    objectLock: read(properties.objectLock, ({ enabled }) => enabled, draft.objectLock),
  };
  return { ...draft, ...copied, isPublicAccessAcknowledged: false };
}
