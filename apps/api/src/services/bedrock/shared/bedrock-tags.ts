import {
  type BedrockClient,
  ListTagsForResourceCommand,
  type Tag,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-bedrock';
import {
  type BedrockAgentClient,
  ListTagsForResourceCommand as ListAgentTagsCommand,
  TagResourceCommand as TagAgentResourceCommand,
  UntagResourceCommand as UntagAgentResourceCommand,
} from '@aws-sdk/client-bedrock-agent';
import {
  type BedrockDataAutomationClient,
  ListTagsForResourceCommand as ListDataAutomationTagsCommand,
  TagResourceCommand as TagDataAutomationResourceCommand,
  UntagResourceCommand as UntagDataAutomationResourceCommand,
} from '@aws-sdk/client-bedrock-data-automation';
import { z } from 'zod';
import { diffTags } from '../../shared/tags.js';
import { withRollback } from '../../shared/with-rollback.js';

const MAX_TAG_COUNT = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;

export type TagMap = Record<string, string>;

export const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAG_COUNT, {
    message: `At most ${MAX_TAG_COUNT} tags`,
  });

/** `loaded` is the tag map the form was opened with; only what the user changed in it is saved. */
export const saveTagsSchema = z.object({
  tags: tagsSchema,
  loaded: z.record(z.string(), z.string()).optional(),
});

export type SaveTagsInput = z.infer<typeof saveTagsSchema>;

export function fromBedrockTags(tags: Tag[] | undefined): TagMap {
  return Object.fromEntries(
    (tags ?? []).flatMap((tag) => (tag.key ? [[tag.key, tag.value ?? '']] : [])),
  );
}

export function toBedrockTags(tags: TagMap | undefined): Tag[] {
  return Object.entries(tags ?? {}).map(([key, value]) => ({ key, value }));
}

interface TagStore {
  read: () => Promise<TagMap>;
  tag: (tags: TagMap) => Promise<unknown>;
  untag: (tagKeys: string[]) => Promise<unknown>;
}

/** Tagging takes two calls, so tags that were removed come back when the new ones are refused. */
async function saveTags(store: TagStore, { tags, loaded }: SaveTagsInput): Promise<void> {
  const current = await store.read();
  const { removedKeys, changedTags } = diffTags(current, tags, loaded);
  await withRollback(async (onFailure) => {
    if (removedKeys.length > 0) {
      await store.untag(removedKeys);
      onFailure(() =>
        store.tag(Object.fromEntries(removedKeys.map((key) => [key, current[key] ?? '']))),
      );
    }
    if (Object.keys(changedTags).length > 0) await store.tag(changedTags);
  });
}

/** The tags of a resource of the control plane, such as a guardrail or an inference profile. */
export async function getResourceTags(client: BedrockClient, resourceARN: string): Promise<TagMap> {
  const response = await client.send(new ListTagsForResourceCommand({ resourceARN }));
  return fromBedrockTags(response.tags);
}

export function saveResourceTags(
  client: BedrockClient,
  resourceARN: string,
  input: SaveTagsInput,
): Promise<void> {
  return saveTags(
    {
      read: () => getResourceTags(client, resourceARN),
      tag: (tags) =>
        client.send(new TagResourceCommand({ resourceARN, tags: toBedrockTags(tags) })),
      untag: (tagKeys) => client.send(new UntagResourceCommand({ resourceARN, tagKeys })),
    },
    input,
  );
}

/** The tags of a resource of the Agents API, such as a knowledge base, a prompt or a flow. */
export async function getAgentResourceTags(
  client: BedrockAgentClient,
  resourceArn: string,
): Promise<TagMap> {
  return (await client.send(new ListAgentTagsCommand({ resourceArn }))).tags ?? {};
}

export function saveAgentResourceTags(
  client: BedrockAgentClient,
  resourceArn: string,
  input: SaveTagsInput,
): Promise<void> {
  return saveTags(
    {
      read: () => getAgentResourceTags(client, resourceArn),
      tag: (tags) => client.send(new TagAgentResourceCommand({ resourceArn, tags })),
      untag: (tagKeys) => client.send(new UntagAgentResourceCommand({ resourceArn, tagKeys })),
    },
    input,
  );
}

/** The tags of a Data Automation project, blueprint or library. */
export async function getDataAutomationTags(
  client: BedrockDataAutomationClient,
  resourceARN: string,
): Promise<TagMap> {
  const response = await client.send(new ListDataAutomationTagsCommand({ resourceARN }));
  return fromBedrockTags(response.tags);
}

export function saveDataAutomationTags(
  client: BedrockDataAutomationClient,
  resourceARN: string,
  input: SaveTagsInput,
): Promise<void> {
  return saveTags(
    {
      read: () => getDataAutomationTags(client, resourceARN),
      tag: (tags) =>
        client.send(
          new TagDataAutomationResourceCommand({ resourceARN, tags: toBedrockTags(tags) }),
        ),
      untag: (tagKeys) =>
        client.send(new UntagDataAutomationResourceCommand({ resourceARN, tagKeys })),
    },
    input,
  );
}
