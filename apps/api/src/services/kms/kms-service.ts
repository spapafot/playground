import {
  CancelKeyDeletionCommand,
  CreateAliasCommand,
  CreateKeyCommand,
  DeleteAliasCommand,
  DescribeKeyCommand,
  DisableKeyCommand,
  DisableKeyRotationCommand,
  EnableKeyCommand,
  EnableKeyRotationCommand,
  GetKeyLastUsageCommand,
  GetKeyPolicyCommand,
  GetKeyRotationStatusCommand,
  GetPublicKeyCommand,
  type KeyMetadata,
  type KeySpec,
  type KeyUsageType,
  type OriginType,
  PutKeyPolicyCommand,
  type RotationsListEntry,
  RotateKeyOnDemandCommand,
  ScheduleKeyDeletionCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateKeyDescriptionCommand,
  paginateListAliases,
  paginateListKeyRotations,
  paginateListKeys,
  paginateListResourceTags,
} from '@aws-sdk/client-kms';
import {
  awsError,
  describeKeyMetadata,
  isNotFound,
  type KmsServiceOptions,
  toIso,
} from './kms-common.js';
import { assertLoadedPolicy, assertLoadedState } from '../shared/loaded-state.js';
import { diffTags } from '../shared/tags.js';
import { withRollback } from '../shared/with-rollback.js';

const ALIAS_PREFIX = 'alias/';
const DEFAULT_POLICY_NAME = 'default';
const NOT_IMPLEMENTED_STATUS = 501;
// PEM bodies are base64 in lines of 64 characters
const PEM_LINE_LENGTH = 64;

export type KeyManager = 'CUSTOMER' | 'AWS';

export interface KeySummary {
  keyId: string;
  arn: string;
  /** Alias names without the "alias/" prefix, as the console shows them. */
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
  /** Null when KMS has no record of a use since tracking started. */
  lastUsed: KeyLastUse | null;
}

export interface KeyAlias {
  /** Without the "alias/" prefix. */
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
  onDemandRotationStartDate: string | null;
  rotations: KeyRotationEntry[];
}

export interface RotationInput {
  enabled: boolean;
  periodInDays: number;
}

/** The two settings that a rotation change writes together, as the page loaded them. */
export type LoadedRotation = Pick<KeyRotation, 'enabled' | 'periodInDays'>;

export interface CreateKeyInput {
  /** Without the "alias/" prefix. */
  alias: string;
  description: string;
  tags: Record<string, string>;
  policy: string;
  keySpec: string;
  keyUsage: string;
  /** AWS_KMS, or EXTERNAL for a key whose material the user imports. */
  origin: string;
}

export interface PublicKey {
  /** The DER public key (SubjectPublicKeyInfo) as PEM, as the console shows and downloads it. */
  pem: string;
  keySpec: string;
  keyUsage: string;
}

export interface ScheduledDeletion {
  deletionDate: string | null;
  pendingWindowInDays: number | null;
}

function withoutAliasPrefix(aliasName: string): string {
  return aliasName.startsWith(ALIAS_PREFIX) ? aliasName.slice(ALIAS_PREFIX.length) : aliasName;
}

function isNotImplemented(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return status === NOT_IMPLEMENTED_STATUS;
}

export function toPem(der: Uint8Array): string {
  const base64 = Buffer.from(der).toString('base64');
  const lines: string[] = [];
  for (let start = 0; start < base64.length; start += PEM_LINE_LENGTH) {
    lines.push(base64.slice(start, start + PEM_LINE_LENGTH));
  }
  return ['-----BEGIN PUBLIC KEY-----', ...lines, '-----END PUBLIC KEY-----', ''].join('\n');
}

export function toKeySummary(metadata: KeyMetadata, aliases: string[]): KeySummary {
  return {
    keyId: metadata.KeyId ?? '',
    arn: metadata.Arn ?? '',
    aliases,
    keyState: metadata.KeyState ?? '',
    keyManager: metadata.KeyManager === 'AWS' ? 'AWS' : 'CUSTOMER',
    keySpec: metadata.KeySpec ?? metadata.CustomerMasterKeySpec ?? '',
    keyUsage: metadata.KeyUsage ?? '',
    origin: metadata.Origin ?? '',
    description: metadata.Description ?? '',
    creationDate: toIso(metadata.CreationDate),
    deletionDate: toIso(metadata.DeletionDate),
    multiRegion: metadata.MultiRegion ?? false,
    currentKeyMaterialId: metadata.CurrentKeyMaterialId ?? null,
    encryptionAlgorithms: metadata.EncryptionAlgorithms ?? [],
    signingAlgorithms: metadata.SigningAlgorithms ?? [],
    macAlgorithms: metadata.MacAlgorithms ?? [],
    keyAgreementAlgorithms: metadata.KeyAgreementAlgorithms ?? [],
    encapsulationAlgorithms: metadata.EncapsulationAlgorithms ?? [],
    expirationModel: metadata.ExpirationModel ?? null,
    validTo: toIso(metadata.ValidTo),
  };
}

export function toRotationEntry(entry: RotationsListEntry): KeyRotationEntry {
  return {
    keyMaterialId: entry.KeyMaterialId ?? null,
    keyMaterialState: entry.KeyMaterialState ?? null,
    rotationDate: toIso(entry.RotationDate),
    rotationType: entry.RotationType ?? null,
  };
}

export function createKmsService({ getClient }: KmsServiceOptions) {
  async function listAliasEntries(keyId?: string): Promise<KeyAlias[]> {
    const aliases: KeyAlias[] = [];
    for await (const page of paginateListAliases({ client: getClient() }, { KeyId: keyId })) {
      for (const alias of page.Aliases ?? []) {
        // ListAliases also names aliases that point at no key (AWS's reserved ones)
        if (keyId === undefined && !alias.TargetKeyId) continue;
        aliases.push({
          name: withoutAliasPrefix(alias.AliasName ?? ''),
          arn: alias.AliasArn ?? '',
          creationDate: toIso(alias.CreationDate),
        });
      }
    }
    return aliases;
  }

  async function aliasNamesByKeyId(): Promise<Map<string, string[]>> {
    const names = new Map<string, string[]>();
    for await (const page of paginateListAliases({ client: getClient() }, {})) {
      for (const alias of page.Aliases ?? []) {
        if (!alias.TargetKeyId || !alias.AliasName) continue;
        const keyAliases = names.get(alias.TargetKeyId) ?? [];
        keyAliases.push(withoutAliasPrefix(alias.AliasName));
        names.set(alias.TargetKeyId, keyAliases);
      }
    }
    return names;
  }

  async function describeOrSkip(keyId: string): Promise<KeyMetadata | null> {
    try {
      const response = await getClient().send(new DescribeKeyCommand({ KeyId: keyId }));
      return response.KeyMetadata ?? null;
    } catch (error) {
      // A key can disappear between ListKeys and DescribeKey
      if (isNotFound(error)) return null;
      throw error;
    }
  }

  /** ListKeys names IDs only, and lists keys pending deletion too, so each key is described. */
  async function listKeys(manager: KeyManager): Promise<KeySummary[]> {
    const keyIds: string[] = [];
    for await (const page of paginateListKeys({ client: getClient() }, {})) {
      keyIds.push(...(page.Keys ?? []).flatMap((key) => (key.KeyId ? [key.KeyId] : [])));
    }
    const [aliases, metadataList] = await Promise.all([
      aliasNamesByKeyId(),
      Promise.all(keyIds.map(describeOrSkip)),
    ]);
    return metadataList
      .filter((metadata): metadata is KeyMetadata => metadata !== null)
      .filter((metadata) => (metadata.KeyManager === 'AWS' ? 'AWS' : 'CUSTOMER') === manager)
      .map((metadata) => toKeySummary(metadata, aliases.get(metadata.KeyId ?? '') ?? []));
  }

  async function countCustomerManagedKeys(): Promise<number> {
    return (await listKeys('CUSTOMER')).length;
  }

  async function describeKey(keyId: string): Promise<KeyMetadata> {
    return describeKeyMetadata(getClient(), keyId);
  }

  async function getLastUse(keyId: string): Promise<KeyLastUse | null> {
    try {
      const response = await getClient().send(new GetKeyLastUsageCommand({ KeyId: keyId }));
      const usage = response.KeyLastUsage;
      if (!usage?.Timestamp && !usage?.Operation) return null;
      return { date: toIso(usage.Timestamp), operation: usage.Operation ?? null };
    } catch (error) {
      // Older emulator releases do not implement it; the page then shows no record
      if (isNotImplemented(error)) return null;
      throw error;
    }
  }

  async function getKey(keyId: string): Promise<KeyDetail> {
    const metadata = await describeKey(keyId);
    const id = metadata.KeyId ?? keyId;
    const [aliases, lastUsed] = await Promise.all([listAliasEntries(id), getLastUse(id)]);
    return {
      ...toKeySummary(
        metadata,
        aliases.map((alias) => alias.name),
      ),
      lastUsed,
    };
  }

  async function assertAliasFree(alias: string): Promise<void> {
    const taken = (await listAliasEntries()).some((entry) => entry.name === alias);
    if (taken) {
      throw awsError('AlreadyExistsException', `An alias with the name ${alias} already exists.`);
    }
  }

  /**
   * The console's create wizard, Single-Region only. The alias is checked first, so a taken name
   * fails before a key exists that could only be scheduled for deletion.
   */
  async function createKey(input: CreateKeyInput): Promise<KeySummary> {
    await assertAliasFree(input.alias);
    const response = await getClient().send(
      new CreateKeyCommand({
        Description: input.description,
        Policy: input.policy,
        KeySpec: input.keySpec as KeySpec,
        KeyUsage: input.keyUsage as KeyUsageType,
        Origin: input.origin as OriginType,
        MultiRegion: false,
        Tags: Object.entries(input.tags).map(([TagKey, TagValue]) => ({ TagKey, TagValue })),
      }),
    );
    const metadata = response.KeyMetadata;
    if (!metadata?.KeyId) throw new Error('CreateKey answered without a key.');
    await getClient().send(
      new CreateAliasCommand({
        AliasName: `${ALIAS_PREFIX}${input.alias}`,
        TargetKeyId: metadata.KeyId,
      }),
    );
    return toKeySummary(metadata, [input.alias]);
  }

  async function updateDescription(keyId: string, description: string): Promise<void> {
    // An empty string clears the description
    await getClient().send(
      new UpdateKeyDescriptionCommand({ KeyId: keyId, Description: description }),
    );
  }

  async function getPublicKey(keyId: string): Promise<PublicKey> {
    const response = await getClient().send(new GetPublicKeyCommand({ KeyId: keyId }));
    return {
      pem: response.PublicKey ? toPem(response.PublicKey) : '',
      keySpec: response.KeySpec ?? '',
      keyUsage: response.KeyUsage ?? '',
    };
  }

  async function getPolicy(keyId: string): Promise<string> {
    const response = await getClient().send(
      new GetKeyPolicyCommand({ KeyId: keyId, PolicyName: DEFAULT_POLICY_NAME }),
    );
    return response.Policy ?? '';
  }

  /** PutKeyPolicy replaces the whole policy, so it needs the one that the page loaded. */
  async function putPolicy(keyId: string, policy: string, loaded?: string): Promise<void> {
    if (loaded !== undefined) {
      assertLoadedPolicy('The key policy', loaded, await getPolicy(keyId));
    }
    await getClient().send(
      new PutKeyPolicyCommand({ KeyId: keyId, PolicyName: DEFAULT_POLICY_NAME, Policy: policy }),
    );
  }

  async function getTags(keyId: string): Promise<Record<string, string>> {
    const tags: Record<string, string> = {};
    for await (const page of paginateListResourceTags({ client: getClient() }, { KeyId: keyId })) {
      for (const tag of page.Tags ?? []) {
        if (tag.TagKey) tags[tag.TagKey] = tag.TagValue ?? '';
      }
    }
    return tags;
  }

  async function putTags(
    keyId: string,
    tags: Record<string, string>,
    loaded?: Record<string, string>,
  ): Promise<void> {
    const current = await getTags(keyId);
    const { removedKeys, changedTags } = diffTags(current, tags, loaded);
    const tagKey = (tagEntries: [string, string][]) =>
      getClient().send(
        new TagResourceCommand({
          KeyId: keyId,
          Tags: tagEntries.map(([TagKey, TagValue]) => ({ TagKey, TagValue })),
        }),
      );
    await withRollback(async (onFailure) => {
      if (removedKeys.length > 0) {
        await getClient().send(new UntagResourceCommand({ KeyId: keyId, TagKeys: removedKeys }));
        onFailure(() => tagKey(removedKeys.map((key) => [key, current[key] ?? ''])));
      }
      if (Object.keys(changedTags).length > 0) await tagKey(Object.entries(changedTags));
    });
  }

  async function getRotationStatus(keyId: string): Promise<Omit<KeyRotation, 'rotations'>> {
    const status = await getClient().send(new GetKeyRotationStatusCommand({ KeyId: keyId }));
    return {
      enabled: status.KeyRotationEnabled ?? false,
      periodInDays: status.RotationPeriodInDays ?? null,
      nextRotationDate: toIso(status.NextRotationDate),
      onDemandRotationStartDate: toIso(status.OnDemandRotationStartDate),
    };
  }

  async function getRotation(keyId: string): Promise<KeyRotation> {
    const status = await getRotationStatus(keyId);
    const rotations: KeyRotationEntry[] = [];
    for await (const page of paginateListKeyRotations({ client: getClient() }, { KeyId: keyId })) {
      rotations.push(...(page.Rotations ?? []).map(toRotationEntry));
    }
    return { ...status, rotations };
  }

  /** On or off and the period go out together, so both have to be as the page loaded them. */
  async function putRotation(
    keyId: string,
    input: RotationInput,
    loaded?: LoadedRotation,
  ): Promise<void> {
    if (loaded) {
      const { enabled, periodInDays } = await getRotationStatus(keyId);
      assertLoadedState('The automatic key rotation', loaded, { enabled, periodInDays });
    }
    if (!input.enabled) {
      await getClient().send(new DisableKeyRotationCommand({ KeyId: keyId }));
      return;
    }
    // Without a period the emulator resets it to 365 days, so it is always sent
    await getClient().send(
      new EnableKeyRotationCommand({ KeyId: keyId, RotationPeriodInDays: input.periodInDays }),
    );
  }

  async function rotateNow(keyId: string): Promise<void> {
    await getClient().send(new RotateKeyOnDemandCommand({ KeyId: keyId }));
  }

  async function enableKey(keyId: string): Promise<void> {
    await getClient().send(new EnableKeyCommand({ KeyId: keyId }));
  }

  async function disableKey(keyId: string): Promise<void> {
    await getClient().send(new DisableKeyCommand({ KeyId: keyId }));
  }

  async function scheduleDeletion(
    keyId: string,
    pendingWindowInDays: number,
  ): Promise<ScheduledDeletion> {
    const response = await getClient().send(
      new ScheduleKeyDeletionCommand({ KeyId: keyId, PendingWindowInDays: pendingWindowInDays }),
    );
    return {
      deletionDate: toIso(response.DeletionDate),
      pendingWindowInDays: response.PendingWindowInDays ?? null,
    };
  }

  async function cancelDeletion(keyId: string): Promise<void> {
    await getClient().send(new CancelKeyDeletionCommand({ KeyId: keyId }));
  }

  async function listKeyAliases(keyId: string): Promise<KeyAlias[]> {
    return listAliasEntries(keyId);
  }

  async function createAlias(keyId: string, alias: string): Promise<KeyAlias> {
    await getClient().send(
      new CreateAliasCommand({ AliasName: `${ALIAS_PREFIX}${alias}`, TargetKeyId: keyId }),
    );
    const created = (await listAliasEntries(keyId)).find((entry) => entry.name === alias);
    return created ?? { name: alias, arn: '', creationDate: null };
  }

  async function deleteAlias(alias: string): Promise<void> {
    await getClient().send(new DeleteAliasCommand({ AliasName: `${ALIAS_PREFIX}${alias}` }));
  }

  return {
    listKeys,
    countCustomerManagedKeys,
    getKey,
    createKey,
    updateDescription,
    getPublicKey,
    getPolicy,
    putPolicy,
    getTags,
    putTags,
    getRotation,
    putRotation,
    rotateNow,
    enableKey,
    disableKey,
    scheduleDeletion,
    cancelDeletion,
    listKeyAliases,
    createAlias,
    deleteAlias,
  };
}

export type KmsService = ReturnType<typeof createKmsService>;
