import {
  ActivateKeySigningKeyCommand,
  CreateKeySigningKeyCommand,
  DeactivateKeySigningKeyCommand,
  DeleteKeySigningKeyCommand,
  DisableHostedZoneDNSSECCommand,
  EnableHostedZoneDNSSECCommand,
  GetDNSSECCommand,
  type KeySigningKey,
  type Route53Client,
} from '@aws-sdk/client-route-53';
import { randomUUID } from 'node:crypto';
import type { KmsService } from '../../kms/kms-service.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { withReason } from '../route53-errors.js';
import { DNSSEC_KEY_POLICY } from './dnssec-key-policy.js';

const ACTIVE = 'ACTIVE';
/** The shortest time that KMS waits before it deletes a key. */
const KEY_DELETION_DAYS = 7;

export interface KeySigningKeyDto {
  name: string;
  status: string;
  statusMessage: string | null;
  kmsKeyArn: string;
  createdAt: string | null;
  lastModifiedAt: string | null;
  keyTag: number | null;
  /** 257 for a key-signing key. */
  flag: number | null;
  signingAlgorithm: string;
  signingAlgorithmType: number | null;
  digestAlgorithm: string;
  digestAlgorithmType: number | null;
  digest: string;
  publicKey: string;
  dnskeyRecord: string;
  /** The value of the DS record that the parent zone needs. */
  dsRecord: string;
}

export interface DnssecDto {
  /** NOT_SIGNING, SIGNING, DELETING, ACTION_NEEDED or INTERNAL_FAILURE. */
  status: string;
  statusMessage: string | null;
  keySigningKeys: KeySigningKeyDto[];
}

export interface NewKeySigningKey {
  name: string;
  isActive: boolean;
  /** A key of KMS that exists, or the alias of one to create with the policy that it needs. */
  kmsKey: { arn: string } | { newAlias: string };
}

/** A key that was made in KMS: how to take it back, and what to say when that fails. */
interface NewKmsKey {
  remove: () => Promise<void>;
  leftover: string;
}

function toKeySigningKey(key: KeySigningKey): KeySigningKeyDto {
  return {
    name: key.Name ?? '',
    status: key.Status ?? '',
    statusMessage: key.StatusMessage || null,
    kmsKeyArn: key.KmsArn ?? '',
    createdAt: key.CreatedDate?.toISOString() ?? null,
    lastModifiedAt: key.LastModifiedDate?.toISOString() ?? null,
    keyTag: key.KeyTag ?? null,
    flag: key.Flag ?? null,
    signingAlgorithm: key.SigningAlgorithmMnemonic ?? '',
    signingAlgorithmType: key.SigningAlgorithmType ?? null,
    digestAlgorithm: key.DigestAlgorithmMnemonic ?? '',
    digestAlgorithmType: key.DigestAlgorithmType ?? null,
    digest: key.DigestValue ?? '',
    publicKey: key.PublicKey ?? '',
    dnskeyRecord: key.DNSKEYRecord ?? '',
    dsRecord: key.DSRecord ?? '',
  };
}

export function createDnssecService(
  getClient: () => Route53Client,
  kms: Pick<KmsService, 'createKey' | 'deleteAlias' | 'scheduleDeletion'>,
) {
  async function getDnssec(hostedZoneId: string): Promise<DnssecDto> {
    const { Status, KeySigningKeys = [] } = await getClient().send(
      new GetDNSSECCommand({ HostedZoneId: hostedZoneId }),
    );
    return {
      status: Status?.ServeSignature ?? '',
      statusMessage: Status?.StatusMessage || null,
      keySigningKeys: KeySigningKeys.map(toKeySigningKey),
    };
  }

  async function changeKeyStatus(
    hostedZoneId: string,
    name: string,
    isActive: boolean,
  ): Promise<void> {
    const input = { HostedZoneId: hostedZoneId, Name: name };
    await withReason(
      isActive
        ? getClient().send(new ActivateKeySigningKeyCommand(input))
        : getClient().send(new DeactivateKeySigningKeyCommand(input)),
    );
  }

  async function deleteKey(hostedZoneId: string, name: string): Promise<void> {
    await withReason(
      getClient().send(new DeleteKeySigningKeyCommand({ HostedZoneId: hostedZoneId, Name: name })),
    );
  }

  /** Also answers with the KMS key when it made one, so that a later step can take it back. */
  async function addKey(
    hostedZoneId: string,
    { name, isActive, kmsKey }: NewKeySigningKey,
  ): Promise<{ keySigningKey: KeySigningKeyDto; newKmsKey: NewKmsKey | null }> {
    return withReportedRollback('Delete it in KMS.', async (onFailure) => {
      let arn: string;
      let newKmsKey: NewKmsKey | null = null;
      if ('arn' in kmsKey) {
        arn = kmsKey.arn;
      } else {
        const alias = kmsKey.newAlias;
        const created = await kms.createKey({
          alias,
          description: `Key-signing key ${name} of the hosted zone ${hostedZoneId}`,
          tags: {},
          policy: DNSSEC_KEY_POLICY,
          keySpec: 'ECC_NIST_P256',
          keyUsage: 'SIGN_VERIFY',
          origin: 'AWS_KMS',
        });
        arn = created.arn;
        newKmsKey = {
          remove: async () => {
            // The alias would keep its name from being used again
            await kms.deleteAlias(alias);
            await kms.scheduleDeletion(created.keyId, KEY_DELETION_DAYS);
          },
          leftover: `The customer managed key ${alias} was created.`,
        };
        onFailure(newKmsKey.remove, newKmsKey.leftover);
      }
      const { KeySigningKey: key } = await withReason(
        getClient().send(
          new CreateKeySigningKeyCommand({
            HostedZoneId: hostedZoneId,
            Name: name,
            Status: isActive ? ACTIVE : 'INACTIVE',
            KeyManagementServiceArn: arn,
            CallerReference: randomUUID(),
          }),
        ),
      );
      return { keySigningKey: toKeySigningKey(key ?? {}), newKmsKey };
    });
  }

  async function createKey(hostedZoneId: string, key: NewKeySigningKey): Promise<KeySigningKeyDto> {
    return (await addKey(hostedZoneId, key)).keySigningKey;
  }

  /** Signs the zone with its active keys, or with a new one that is made first. */
  async function enableSigning(
    hostedZoneId: string,
    newKey: Omit<NewKeySigningKey, 'isActive'> | null,
  ): Promise<void> {
    const leftoverText = 'Check the key-signing keys of the hosted zone and the keys in KMS.';
    await withReportedRollback(leftoverText, async (onFailure) => {
      if (newKey) {
        const { name } = newKey;
        const { newKmsKey } = await addKey(hostedZoneId, { ...newKey, isActive: true });
        let isRemoved = false;
        // The undo steps run newest first, so the key-signing key goes before its KMS key
        if (newKmsKey) {
          onFailure(async () => {
            if (!isRemoved) throw new Error(`The key-signing key ${name} still needs its KMS key.`);
            await newKmsKey.remove();
          }, newKmsKey.leftover);
        }
        onFailure(async () => {
          await changeKeyStatus(hostedZoneId, name, false);
          await deleteKey(hostedZoneId, name);
          isRemoved = true;
        }, `The key-signing key ${name} was created.`);
      }
      await withReason(
        getClient().send(new EnableHostedZoneDNSSECCommand({ HostedZoneId: hostedZoneId })),
      );
    });
  }

  async function disableSigning(hostedZoneId: string): Promise<void> {
    await withReason(
      getClient().send(new DisableHostedZoneDNSSECCommand({ HostedZoneId: hostedZoneId })),
    );
  }

  return { getDnssec, enableSigning, disableSigning, createKey, changeKeyStatus, deleteKey };
}

export type DnssecService = ReturnType<typeof createDnssecService>;
