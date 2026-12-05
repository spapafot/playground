// Mirrors the DTOs of apps/api/src/services/ecr/ecr-service.ts

export type TagMutability = 'MUTABLE' | 'IMMUTABLE';
export type EncryptionType = 'AES256' | 'KMS';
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
