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
  type KeyMetadata,
  type KMSClient,
  PutKeyPolicyCommand,
  type RotationsListEntry,
  RotateKeyOnDemandCommand,
  ScheduleKeyDeletionCommand,
  TagResourceCommand,
  UntagResourceCommand,
  paginateListAliases,
  paginateListKeyRotations,
  paginateListKeys,
  paginateListResourceTags,
} from '@aws-sdk/client-kms';

const ALIAS_PREFIX = 'alias/';
const DEFAULT_POLICY_NAME = 'default';
const NOT_FOUND = 'NotFoundException';
const NOT_IMPLEMENTED_STATUS = 501;
// The default create path: the console's step 1 choices that Playground offers
const DEFAULT_KEY_SPEC = 'SYMMETRIC_DEFAULT';
const DEFAULT_KEY_USAGE = 'ENCRYPT_DECRYPT';
const DEFAULT_ORIGIN = 'AWS_KMS';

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

export interface CreateKeyInput {
  /** Without the "alias/" prefix. */
  alias: string;
  description: string;
  tags: Record<string, string>;
  policy: string;
}

export interface ScheduledDeletion {
  deletionDate: string | null;
  pendingWindowInDays: number | null;
}

export interface KmsServiceOptions {
  getClient: () => KMSClient;
}

function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

function withoutAliasPrefix(aliasName: string): string {
  return aliasName.startsWith(ALIAS_PREFIX) ? aliasName.slice(ALIAS_PREFIX.length) : aliasName;
}

function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === NOT_FOUND;
}

function isNotImplemented(error: unknown): boolean {
  const status = (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
  return status === NOT_IMPLEMENTED_STATUS;
}

/** A 400 with an AWS error name, so the global error handler maps it like the emulator's own. */
function awsError(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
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

export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): { removedKeys: string[]; changedTags: Record<string, string> } {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in desired)),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(([key, value]) => current[key] !== value),
    ),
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
    const response = await getClient().send(new DescribeKeyCommand({ KeyId: keyId }));
    if (!response.KeyMetadata) throw awsError(NOT_FOUND, `Key '${keyId}' does not exist`);
    return response.KeyMetadata;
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
   * The console's default create path. The alias is checked first, so a taken name fails before
   * a key exists that could only be scheduled for deletion.
   */
  async function createKey(input: CreateKeyInput): Promise<KeySummary> {
    await assertAliasFree(input.alias);
    const response = await getClient().send(
      new CreateKeyCommand({
        Description: input.description,
        Policy: input.policy,
        KeySpec: DEFAULT_KEY_SPEC,
        KeyUsage: DEFAULT_KEY_USAGE,
        Origin: DEFAULT_ORIGIN,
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

  async function getPolicy(keyId: string): Promise<string> {
    const response = await getClient().send(
      new GetKeyPolicyCommand({ KeyId: keyId, PolicyName: DEFAULT_POLICY_NAME }),
    );
    return response.Policy ?? '';
  }

  async function putPolicy(keyId: string, policy: string): Promise<void> {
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

  async function putTags(keyId: string, tags: Record<string, string>): Promise<void> {
    const { removedKeys, changedTags } = diffTags(await getTags(keyId), tags);
    if (removedKeys.length > 0) {
      await getClient().send(new UntagResourceCommand({ KeyId: keyId, TagKeys: removedKeys }));
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagResourceCommand({
          KeyId: keyId,
          Tags: Object.entries(changedTags).map(([TagKey, TagValue]) => ({ TagKey, TagValue })),
        }),
      );
    }
  }

  async function getRotation(keyId: string): Promise<KeyRotation> {
    const status = await getClient().send(new GetKeyRotationStatusCommand({ KeyId: keyId }));
    const rotations: KeyRotationEntry[] = [];
    for await (const page of paginateListKeyRotations({ client: getClient() }, { KeyId: keyId })) {
      rotations.push(...(page.Rotations ?? []).map(toRotationEntry));
    }
    return {
      enabled: status.KeyRotationEnabled ?? false,
      periodInDays: status.RotationPeriodInDays ?? null,
      nextRotationDate: toIso(status.NextRotationDate),
      onDemandRotationStartDate: toIso(status.OnDemandRotationStartDate),
      rotations,
    };
  }

  async function putRotation(keyId: string, input: RotationInput): Promise<void> {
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
