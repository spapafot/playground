import { randomUUID } from 'node:crypto';
import {
  type CloudFrontClient,
  CreatePublicKeyCommand,
  DeletePublicKeyCommand,
  GetPublicKeyCommand,
  GetPublicKeyConfigCommand,
  ListPublicKeysCommand,
  type PublicKeyConfig,
  UpdatePublicKeyCommand,
} from '@aws-sdk/client-cloudfront';
import { mergeChanges } from '../merge-changes.js';
import { deleteWithETag, saveWithETag } from '../save-with-etag.js';
import { listStoredKeyGroups } from './key-groups-service.js';

export interface PublicKeySummary {
  id: string;
  name: string;
  description: string;
  /** In PEM format. */
  encodedKey: string;
  /** ISO 8601. */
  createdAt: string | null;
}

export interface PublicKeyDetail extends PublicKeySummary {
  keyGroups: { id: string; name: string }[];
}

export type NewPublicKey = Pick<PublicKeySummary, 'name' | 'description' | 'encodedKey'>;

/** CloudFront changes neither the name nor the key itself. */
export type PublicKeySettings = Pick<PublicKeySummary, 'description'>;

interface PublicKeyAnswer {
  Id?: string;
  CreatedTime?: Date;
  Name?: string;
  Comment?: string;
  EncodedKey?: string;
}

function toPublicKey(answer: PublicKeyAnswer): PublicKeySummary {
  return {
    id: answer.Id ?? '',
    name: answer.Name ?? '',
    description: answer.Comment ?? '',
    encodedKey: answer.EncodedKey ?? '',
    createdAt: answer.CreatedTime?.toISOString() ?? null,
  };
}

export function createPublicKeysService(getClient: () => CloudFrontClient) {
  /** The SDK has no paginator for public keys. */
  async function listPublicKeys(): Promise<PublicKeySummary[]> {
    const keys: PublicKeySummary[] = [];
    let marker: string | undefined;
    do {
      const { PublicKeyList: page } = await getClient().send(
        new ListPublicKeysCommand({ Marker: marker }),
      );
      keys.push(...(page?.Items ?? []).map(toPublicKey));
      marker = page?.NextMarker || undefined;
    } while (marker);
    return keys;
  }

  async function getPublicKey(id: string): Promise<PublicKeyDetail> {
    // First, so a missing one answers 404 before the key groups are read
    const { PublicKey: key } = await getClient().send(new GetPublicKeyCommand({ Id: id }));
    const keyGroups = await listStoredKeyGroups(getClient());
    return {
      ...toPublicKey({ ...key, ...key?.PublicKeyConfig }),
      keyGroups: keyGroups
        .filter(({ publicKeyIds }) => publicKeyIds.includes(id))
        .map((group) => ({ id: group.id, name: group.name })),
    };
  }

  async function createPublicKey(settings: NewPublicKey): Promise<{ id: string }> {
    const { PublicKey: key } = await getClient().send(
      new CreatePublicKeyCommand({
        PublicKeyConfig: {
          CallerReference: randomUUID(),
          Name: settings.name,
          Comment: settings.description,
          EncodedKey: settings.encodedKey,
        },
      }),
    );
    return { id: key?.Id ?? '' };
  }

  async function readConfig(id: string) {
    const { PublicKeyConfig: state, ETag: eTag } = await getClient().send(
      new GetPublicKeyConfigCommand({ Id: id }),
    );
    return { state: state as PublicKeyConfig, eTag };
  }

  async function updatePublicKey(
    id: string,
    { loaded, ...edited }: PublicKeySettings & { loaded?: PublicKeySettings },
  ): Promise<void> {
    const subject = `The public key ${id}`;
    await saveWithETag(
      {
        subject,
        read: () => readConfig(id),
        write: (config, eTag) =>
          getClient().send(
            new UpdatePublicKeyCommand({ Id: id, IfMatch: eTag, PublicKeyConfig: config }),
          ),
      },
      (config) => {
        const current = { description: config.Comment ?? '' };
        const { description } = mergeChanges(subject, { current, edited, loaded });
        return description === current.description ? config : { ...config, Comment: description };
      },
    );
  }

  async function deletePublicKey(id: string): Promise<void> {
    await deleteWithETag(
      `The public key ${id}`,
      async () => (await readConfig(id)).eTag,
      (eTag) => getClient().send(new DeletePublicKeyCommand({ Id: id, IfMatch: eTag })),
    );
  }

  return { listPublicKeys, getPublicKey, createPublicKey, updatePublicKey, deletePublicKey };
}

export type PublicKeysService = ReturnType<typeof createPublicKeysService>;
