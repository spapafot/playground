/** Mirrors of the DTOs of /api/ec2/key-pairs. */
import type { Ec2Tag } from '../shared/ec2-shared-types';

export type KeyPairType = 'rsa' | 'ed25519';
export type KeyFormat = 'pem' | 'ppk';

export interface KeyPairSummary {
  keyPairId: string;
  keyName: string;
  keyType: string | null;
  keyFingerprint: string | null;
  createTime: string | null;
  tags: Ec2Tag[];
}

/** keyMaterial is the private key; it exists only in this response, so download it at once. */
export interface CreatedKeyPair {
  keyPairId: string;
  keyName: string;
  keyFingerprint: string | null;
  keyMaterial: string;
}

export interface CreateKeyPairInput {
  keyName: string;
  keyType: KeyPairType;
  keyFormat: KeyFormat;
  tags: Ec2Tag[];
}

export interface ImportKeyPairInput {
  keyName: string;
  publicKeyMaterial: string;
  tags: Ec2Tag[];
}
