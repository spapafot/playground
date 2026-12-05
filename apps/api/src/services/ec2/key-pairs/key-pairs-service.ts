import {
  CreateKeyPairCommand,
  DeleteKeyPairCommand,
  DescribeKeyPairsCommand,
  type EC2Client,
  ImportKeyPairCommand,
  type KeyPairInfo,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, toIsoTime, toTags } from '../ec2-mappers.js';
import { toTagSpecifications } from '../security-groups/network-security-helpers.js';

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

/** The private key is in keyMaterial; EC2 returns it once, and the API never keeps it. */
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
  /** The public key as text: OpenSSH, base64 DER or RFC 4716. */
  publicKeyMaterial: string;
  tags: Ec2Tag[];
}

export function toKeyPairSummary(keyPair: KeyPairInfo): KeyPairSummary {
  return {
    keyPairId: keyPair.KeyPairId ?? '',
    keyName: keyPair.KeyName ?? '',
    keyType: keyPair.KeyType ?? null,
    keyFingerprint: keyPair.KeyFingerprint ?? null,
    createTime: toIsoTime(keyPair.CreateTime),
    tags: toTags(keyPair.Tags),
  };
}

export function createKeyPairsService(getClient: () => EC2Client) {
  /** DescribeKeyPairs has no paging: it always returns every key pair. */
  async function listKeyPairs(): Promise<KeyPairSummary[]> {
    const response = await getClient().send(new DescribeKeyPairsCommand({}));
    return (response.KeyPairs ?? []).map(toKeyPairSummary);
  }

  async function createKeyPair(input: CreateKeyPairInput): Promise<CreatedKeyPair> {
    const response = await getClient().send(
      new CreateKeyPairCommand({
        KeyName: input.keyName,
        KeyType: input.keyType,
        KeyFormat: input.keyFormat,
        TagSpecifications: toTagSpecifications('key-pair', input.tags),
      }),
    );
    return {
      keyPairId: response.KeyPairId ?? '',
      keyName: response.KeyName ?? input.keyName,
      keyFingerprint: response.KeyFingerprint ?? null,
      keyMaterial: response.KeyMaterial ?? '',
    };
  }

  async function importKeyPair(input: ImportKeyPairInput): Promise<KeyPairSummary> {
    const response = await getClient().send(
      new ImportKeyPairCommand({
        KeyName: input.keyName,
        // The SDK base64-encodes the blob, as the EC2 API expects
        PublicKeyMaterial: new TextEncoder().encode(input.publicKeyMaterial.trim()),
        TagSpecifications: toTagSpecifications('key-pair', input.tags),
      }),
    );
    return {
      keyPairId: response.KeyPairId ?? '',
      keyName: response.KeyName ?? input.keyName,
      keyType: null,
      keyFingerprint: response.KeyFingerprint ?? null,
      createTime: null,
      tags: toTags(response.Tags),
    };
  }

  async function deleteKeyPair(keyPairId: string): Promise<void> {
    await getClient().send(new DeleteKeyPairCommand({ KeyPairId: keyPairId }));
  }

  return { listKeyPairs, createKeyPair, importKeyPair, deleteKeyPair };
}

export type KeyPairsService = ReturnType<typeof createKeyPairsService>;
