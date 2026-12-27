import {
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';
import { saveTags, type TagMap } from '../../shared/save-tags.js';
import type { AgentCoreContext } from '../agentcore-context.js';

const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
const MAX_ARN_LENGTH = 1011;
const AGENTCORE_ARN_PATTERN = /^arn:aws(-[^:]+)?:bedrock-agentcore:[a-z0-9-]+:[0-9]{12}:.+$/;

export type { TagMap };

export const tagsSchema = z.record(
  z.string().min(1).max(MAX_TAG_KEY_LENGTH),
  z.string().max(MAX_TAG_VALUE_LENGTH),
);

export const resourceArnSchema = z
  .string()
  .max(MAX_ARN_LENGTH)
  .regex(AGENTCORE_ARN_PATTERN, 'Expected the ARN of an AgentCore resource');

/** For a create request, which refuses an empty map. */
export function tagsOrNone(tags: TagMap | undefined): TagMap | undefined {
  return tags && Object.keys(tags).length > 0 ? tags : undefined;
}

export async function getResourceTags(context: AgentCoreContext, arn: string): Promise<TagMap> {
  const response = await context
    .control()
    .send(new ListTagsForResourceCommand({ resourceArn: arn }));
  return { ...response.tags };
}

/** `loaded` holds the tags that the form was opened with: only what the user changed is saved. */
export async function saveResourceTags(
  context: AgentCoreContext,
  arn: string,
  tags: TagMap,
  loaded?: TagMap,
): Promise<void> {
  const control = context.control();
  await saveTags(
    await getResourceTags(context, arn),
    { tags, loaded },
    {
      remove: (tagKeys) => control.send(new UntagResourceCommand({ resourceArn: arn, tagKeys })),
      set: (added) => control.send(new TagResourceCommand({ resourceArn: arn, tags: added })),
    },
  );
}
