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
}

export interface CreateKeyInput {
  alias: string;
  description: string;
  tags: Record<string, string>;
  policy: string;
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
