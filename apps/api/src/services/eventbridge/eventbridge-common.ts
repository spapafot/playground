import {
  ListTagsForResourceCommand,
  type Tag,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-eventbridge';
import type { EventBridgeContext } from './eventbridge-context.js';

export const PAGE_SIZE = 100;
const HTTP_BAD_REQUEST = 400;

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

/** Replaces the resource's tags with the given set. */
export async function setTags(
  context: EventBridgeContext,
  resourceArn: string,
  tags: Record<string, string>,
): Promise<void> {
  const currentTags = await getTags(context, resourceArn);
  const removedKeys = Object.keys(currentTags).filter((key) => !(key in tags));

  if (removedKeys.length > 0) {
    await context
      .eventbridge()
      .send(new UntagResourceCommand({ ResourceARN: resourceArn, TagKeys: removedKeys }));
  }
  if (Object.keys(tags).length > 0) {
    await context
      .eventbridge()
      .send(new TagResourceCommand({ ResourceARN: resourceArn, Tags: recordToTags(tags) }));
  }
}
