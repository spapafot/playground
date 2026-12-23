// Mirrors the DTOs of apps/api/src/services/ecr/ecr-service.ts

export type TagMutability = 'MUTABLE' | 'IMMUTABLE';
/** The last one encrypts twice; ECR offers it only in some Regions. */
export type EncryptionType = 'AES256' | 'KMS' | 'KMS_DSSE';
export type ImageType = 'Image' | 'Image Index' | 'Artifact';

export interface RepositorySummary {
  name: string;
  arn: string;
  /** Where docker login and pull reach the repository: the emulator's registry host. */
  uri: string;
  emulatorUri: string | null;
  createdAt: string | null;
  tagMutability: TagMutability;
  tagMutabilityExclusions: string[];
  encryptionType: string;
  kmsKey: string | null;
  /** The repository's own setting; the registry's scan rules can turn scan on push on as well. */
  scanOnPush: boolean;
}

export interface ImageSummary {
  digest: string;
  tags: string[];
  type: ImageType;
  pushedAt: string | null;
  sizeInBytes: number | null;
  lastPulledAt: string | null;
  manifestMediaType: string | null;
  artifactMediaType: string | null;
}

export interface ImageDetail extends ImageSummary {
  manifest: string | null;
}

export interface TagMutabilityInput {
  tagMutability: TagMutability;
  exclusionFilters: string[];
}

export interface CreateRepositoryInput extends TagMutabilityInput {
  name: string;
  encryptionType: EncryptionType;
  /** Only with KMS encryption. */
  kmsKey?: string;
  scanOnPush: boolean;
}

export interface UpdateRepositoryInput extends TagMutabilityInput {
  scanOnPush: boolean;
}

export interface DeleteImagesResult {
  deleted: string[];
  failures: { digest: string; code: string; reason: string }[];
}

export interface RegistryInfo {
  host: string;
  endpoint: string;
  region: string;
  configFile: string;
  credentialsFile: string;
  caFile: string;
}

/** A save says what it was built from: the API refuses it when that is no longer the policy. */
export interface SavePolicyInput {
  /** null deletes the policy. */
  policy: string | null;
  loaded: string | null;
}
