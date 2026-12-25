/** Mirrors the DTOs of apps/api/src/services/kms/kms-service.ts. */

export type KeyManager = 'CUSTOMER' | 'AWS';

export interface KeySummary {
  keyId: string;
  arn: string;
  /** Alias names without the "alias/" prefix. */
  aliases: string[];
  keyState: string;
  keyManager: KeyManager;
  keySpec: string;
  keyUsage: string;
  origin: string;
  description: string;
  creationDate: string | null;
  deletionDate: string | null;
  multiRegion: boolean;
  currentKeyMaterialId: string | null;
  encryptionAlgorithms: string[];
  signingAlgorithms: string[];
  macAlgorithms: string[];
  keyAgreementAlgorithms: string[];
  encapsulationAlgorithms: string[];
  /** Imported key material only: KEY_MATERIAL_EXPIRES or KEY_MATERIAL_DOES_NOT_EXPIRE. */
  expirationModel: string | null;
  validTo: string | null;
}

export interface KeyLastUse {
  date: string | null;
  operation: string | null;
}

export interface KeyDetail extends KeySummary {
  lastUsed: KeyLastUse | null;
}

export interface KeyAlias {
  name: string;
  arn: string;
  creationDate: string | null;
}

export interface KeyRotationEntry {
  keyMaterialId: string | null;
  keyMaterialState: string | null;
  rotationDate: string | null;
  rotationType: string | null;
}

export interface KeyRotation {
  enabled: boolean;
  periodInDays: number | null;
  nextRotationDate: string | null;
  /** Set while an on-demand rotation runs. */
  onDemandRotationStartDate: string | null;
  rotations: KeyRotationEntry[];
}

export interface RotationInput {
  enabled: boolean;
  periodInDays: number;
  /** What the dialog was opened with. */
  loaded: Pick<KeyRotation, 'enabled' | 'periodInDays'>;
}

export interface KeyPolicyInput {
  policy: string;
  /** The policy that the new one was built from. */
  loaded: string;
}

export interface KeyTagsInput {
  tags: Record<string, string>;
  /** The tags that the dialog was opened with. */
  loaded: Record<string, string>;
}

export interface CreateKeyInput {
  alias: string;
  description: string;
  tags: Record<string, string>;
  policy: string;
  keySpec: string;
  keyUsage: string;
  /** AWS_KMS, or EXTERNAL for imported key material. */
  origin: string;
}

export interface PublicKey {
  pem: string;
  keySpec: string;
  keyUsage: string;
}

export interface Grant {
  grantId: string;
  /** "" when the grant has no name. */
  name: string;
  granteePrincipal: string;
  retiringPrincipal: string | null;
  operations: string[];
  encryptionContextEquals: Record<string, string>;
  encryptionContextSubset: Record<string, string>;
  creationDate: string | null;
}

export interface CreateGrantInput {
  granteePrincipal: string;
  retiringPrincipal?: string;
  operations: string[];
  name?: string;
  encryptionContextEquals?: Record<string, string>;
  encryptionContextSubset?: Record<string, string>;
}

export interface KeyMaterial {
  keyMaterialId: string | null;
  description: string | null;
  /** IMPORTED or PENDING_IMPORT. */
  importState: string | null;
  /** CURRENT, NON_CURRENT or PENDING_ROTATION. */
  keyMaterialState: string | null;
  expirationModel: string | null;
  validTo: string | null;
  rotationDate: string | null;
  rotationType: string | null;
}

export type ImportType = 'EXISTING_KEY_MATERIAL' | 'NEW_KEY_MATERIAL';

export interface ImportKeyMaterialInput {
  /** The plaintext key material, base64. */
  material: string;
  /** Null when the key material does not expire. */
  expiresAt: string | null;
  importType: ImportType;
  description?: string;
}

export interface ScheduledDeletion {
  deletionDate: string | null;
  pendingWindowInDays: number | null;
}

/** An IAM user or role the create wizard can name in the key policy. */
export interface KeyPrincipal {
  name: string;
  arn: string;
  path: string;
  type: 'User' | 'Role';
}
