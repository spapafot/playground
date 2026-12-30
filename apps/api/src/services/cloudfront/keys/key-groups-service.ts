import {
  type CloudFrontClient,
  CreateKeyGroupCommand,
  DeleteKeyGroupCommand,
  GetKeyGroupCommand,
  type KeyGroup,
  type KeyGroupConfig,
  ListKeyGroupsCommand,
  UpdateKeyGroupCommand,
} from '@aws-sdk/client-cloudfront';
import { type BehaviorUse, findBehaviorUses } from '../behaviors/behavior-uses.js';
import { listDistributionSummaries } from '../distributions/distribution-store.js';
import { mergeChanges } from '../merge-changes.js';
import { deleteWithETag, saveWithETag } from '../save-with-etag.js';

export interface KeyGroupSettings {
  name: string;
  description: string;
  publicKeyIds: string[];
}

export interface KeyGroupSummary extends KeyGroupSettings {
  id: string;
  /** ISO 8601. */
  lastModifiedAt: string | null;
}

export interface KeyGroupDetail extends KeyGroupSummary {
  usedBy: BehaviorUse[];
}

function toSettings(config: KeyGroupConfig | undefined): KeyGroupSettings {
  return {
    name: config?.Name ?? '',
    description: config?.Comment ?? '',
    publicKeyIds: config?.Items ?? [],
  };
}

function toConfig({ name, description, publicKeyIds }: KeyGroupSettings): KeyGroupConfig {
  return { Name: name, Comment: description, Items: publicKeyIds };
}

function toKeyGroup(group: KeyGroup | undefined): KeyGroupSummary {
  return {
    id: group?.Id ?? '',
    ...toSettings(group?.KeyGroupConfig),
    lastModifiedAt: group?.LastModifiedTime?.toISOString() ?? null,
  };
}

/** The SDK has no paginator for key groups. */
export async function listStoredKeyGroups(client: CloudFrontClient): Promise<KeyGroupSummary[]> {
  const groups: KeyGroupSummary[] = [];
  let marker: string | undefined;
  do {
    const { KeyGroupList: page } = await client.send(new ListKeyGroupsCommand({ Marker: marker }));
    groups.push(...(page?.Items ?? []).map((item) => toKeyGroup(item.KeyGroup)));
    marker = page?.NextMarker || undefined;
  } while (marker);
  return groups;
}

export function createKeyGroupsService(getClient: () => CloudFrontClient) {
  async function readKeyGroup(id: string) {
    const { KeyGroup: group, ETag: eTag } = await getClient().send(
      new GetKeyGroupCommand({ Id: id }),
    );
    return { group, state: toSettings(group?.KeyGroupConfig), eTag };
  }

  async function getKeyGroup(id: string): Promise<KeyGroupDetail> {
    // First, so a missing one answers 404 before the distributions are read
    const { group } = await readKeyGroup(id);
    const distributions = await listDistributionSummaries(getClient());
    return {
      ...toKeyGroup(group),
      usedBy: findBehaviorUses(
        distributions,
        ({ TrustedKeyGroups: trusted }) => trusted?.Items?.includes(id) ?? false,
      ),
    };
  }

  async function createKeyGroup(settings: KeyGroupSettings): Promise<{ id: string }> {
    const { KeyGroup: group } = await getClient().send(
      new CreateKeyGroupCommand({ KeyGroupConfig: toConfig(settings) }),
    );
    return { id: group?.Id ?? '' };
  }

  async function updateKeyGroup(
    id: string,
    { loaded, ...edited }: KeyGroupSettings & { loaded?: KeyGroupSettings },
  ): Promise<void> {
    const subject = `The key group ${id}`;
    await saveWithETag(
      {
        subject,
        read: () => readKeyGroup(id),
        write: (settings, eTag) =>
          getClient().send(
            new UpdateKeyGroupCommand({
              Id: id,
              IfMatch: eTag,
              KeyGroupConfig: toConfig(settings),
            }),
          ),
      },
      (current) => mergeChanges(subject, { current, edited, loaded }, { lists: ['publicKeyIds'] }),
    );
  }

  async function deleteKeyGroup(id: string): Promise<void> {
    await deleteWithETag(
      `The key group ${id}`,
      async () => (await readKeyGroup(id)).eTag,
      (eTag) => getClient().send(new DeleteKeyGroupCommand({ Id: id, IfMatch: eTag })),
    );
  }

  return {
    listKeyGroups: () => listStoredKeyGroups(getClient()),
    getKeyGroup,
    createKeyGroup,
    updateKeyGroup,
    deleteKeyGroup,
  };
}

export type KeyGroupsService = ReturnType<typeof createKeyGroupsService>;
