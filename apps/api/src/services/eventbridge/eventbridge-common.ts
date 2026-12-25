import {
  ListTagsForResourceCommand,
  type Tag,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-eventbridge';
import { saveTags, type TagsChange } from '../shared/save-tags.js';
import type { EventBridgeContext } from './eventbridge-context.js';

export const PAGE_SIZE = 100;
const HTTP_BAD_REQUEST = 400;
export const NOT_FOUND_ERROR = 'ResourceNotFoundException';

/**
 * An error the SDK would raise for invalid input. toApiError maps it by name and status, so a
 * name such as ResourceAlreadyExistsException becomes a 409.
 */
export class EventBridgeRequestError extends Error {
  readonly $metadata = { httpStatusCode: HTTP_BAD_REQUEST };

  constructor(name: string, message: string) {
    super(message);
    this.name = name;
  }
}

/**
 * Reads a connection or an API destination. EventBridge begins the error about a missing one with
 * its own operation, "Failed to describe the connection(s).", so Playground words it itself.
 */
export async function describeNamed<Output>(
  resource: string,
  describe: () => Promise<Output>,
): Promise<Output> {
  try {
    return await describe();
  } catch (error) {
    if (!(error instanceof Error) || error.name !== NOT_FOUND_ERROR) throw error;
    throw new EventBridgeRequestError(NOT_FOUND_ERROR, `${resource} does not exist.`);
  }
}

export function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

export function tagsToRecord(tags: Tag[] | undefined): Record<string, string> {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

export function recordToTags(tags: Record<string, string>): Tag[] {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

export async function getTags(
  context: EventBridgeContext,
  resourceArn: string,
): Promise<Record<string, string>> {
  const response = await context
    .eventbridge()
    .send(new ListTagsForResourceCommand({ ResourceARN: resourceArn }));
  return tagsToRecord(response.Tags);
}

/** Saves what the user changed in the resource's tags. */
export async function setTags(
  context: EventBridgeContext,
  resourceArn: string,
  change: TagsChange,
): Promise<void> {
  await saveTags(await getTags(context, resourceArn), change, {
    remove: (keys) =>
      context
        .eventbridge()
        .send(new UntagResourceCommand({ ResourceARN: resourceArn, TagKeys: keys })),
    set: (tags) =>
      context
        .eventbridge()
        .send(new TagResourceCommand({ ResourceARN: resourceArn, Tags: recordToTags(tags) })),
  });
}
