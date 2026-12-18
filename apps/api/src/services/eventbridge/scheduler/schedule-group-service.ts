import {
  CreateScheduleGroupCommand,
  DeleteScheduleGroupCommand,
  GetScheduleGroupCommand,
  type GetScheduleGroupCommandOutput,
  ListTagsForResourceCommand,
  paginateListScheduleGroups,
  type ScheduleGroupState,
  type ScheduleGroupSummary,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-scheduler';
import { tagsToRecord } from '../eventbridge-common.js';
import type { EventBridgeContext } from '../eventbridge-context.js';

const DEFAULT_GROUP_NAME = 'default';

export interface ScheduleGroup {
  name: string;
  arn: string;
  state: ScheduleGroupState;
  isDefault: boolean;
  createdAt: string | null;
  modifiedAt: string | null;
}

export interface ScheduleGroupDetail extends ScheduleGroup {
  tags: Record<string, string>;
}

function toScheduleGroup(
  group: ScheduleGroupSummary | GetScheduleGroupCommandOutput,
): ScheduleGroup {
  return {
    name: group.Name ?? '',
    arn: group.Arn ?? '',
    state: group.State ?? 'ACTIVE',
    isDefault: group.Name === DEFAULT_GROUP_NAME,
    createdAt: group.CreationDate?.toISOString() ?? null,
    modifiedAt: group.LastModificationDate?.toISOString() ?? null,
  };
}

async function getGroupTags(
  context: EventBridgeContext,
  arn: string,
): Promise<Record<string, string>> {
  const response = await context
    .scheduler()
    .send(new ListTagsForResourceCommand({ ResourceArn: arn }));
  return tagsToRecord(response.Tags);
}

export async function listScheduleGroups(context: EventBridgeContext): Promise<ScheduleGroup[]> {
  const groups: ScheduleGroup[] = [];
  for await (const page of paginateListScheduleGroups({ client: context.scheduler() }, {})) {
    groups.push(...(page.ScheduleGroups ?? []).map(toScheduleGroup));
  }
  return groups;
}

export async function getScheduleGroup(
  context: EventBridgeContext,
  name: string,
): Promise<ScheduleGroupDetail> {
  const response = await context.scheduler().send(new GetScheduleGroupCommand({ Name: name }));
  const group = toScheduleGroup(response);
  return { ...group, tags: await getGroupTags(context, group.arn) };
}

export async function createScheduleGroup(
  context: EventBridgeContext,
  name: string,
  tags: Record<string, string>,
): Promise<string> {
  const response = await context.scheduler().send(
    new CreateScheduleGroupCommand({
      Name: name,
      Tags: Object.keys(tags).length > 0 ? sdkTags(tags) : undefined,
    }),
  );
  return response.ScheduleGroupArn ?? '';
}

/** The Scheduler SDK types a tag with two required members, unlike the EventBridge SDK. */
function sdkTags(tags: Record<string, string>): Array<{ Key: string; Value: string }> {
  return Object.entries(tags).map(([Key, Value]) => ({ Key, Value }));
}

/** Deletes the group together with every schedule in it. */
export async function deleteScheduleGroup(
  context: EventBridgeContext,
  name: string,
): Promise<void> {
  await context.scheduler().send(new DeleteScheduleGroupCommand({ Name: name }));
}

/** Replaces the group's tags with the given set. */
export async function setScheduleGroupTags(
  context: EventBridgeContext,
  name: string,
  tags: Record<string, string>,
): Promise<void> {
  const { arn, tags: currentTags } = await getScheduleGroup(context, name);
  const removedKeys = Object.keys(currentTags).filter((key) => !(key in tags));
  if (removedKeys.length > 0) {
    await context
      .scheduler()
      .send(new UntagResourceCommand({ ResourceArn: arn, TagKeys: removedKeys }));
  }
  if (Object.keys(tags).length > 0) {
    await context
      .scheduler()
      .send(new TagResourceCommand({ ResourceArn: arn, Tags: sdkTags(tags) }));
  }
}
