import {
  CreateRuleCommand,
  DeleteRuleCommand,
  GetRuleCommand,
  type GetRuleResponse,
  ListRulesCommand,
  ListTagsForResourceCommand,
  LockRuleCommand,
  type LockConfiguration,
  ResourceNotFoundException,
  type ResourceTag,
  type RetentionPeriod,
  TagResourceCommand,
  UnlockRuleCommand,
  UntagResourceCommand,
  UpdateRuleCommand,
} from '@aws-sdk/client-rbin';
import { diffTags } from '../../shared/tags.js';
import type { Ec2Context } from '../ec2-context.js';
import { type Ec2Tag, toTags } from '../ec2-mappers.js';

export const RECYCLE_BIN_RESOURCE_TYPES = ['EBS_SNAPSHOT', 'EC2_IMAGE', 'EBS_VOLUME'] as const;
export type RecycleBinResourceType = (typeof RECYCLE_BIN_RESOURCE_TYPES)[number];

const NAME_TAG = 'Name';
const DAYS = 'DAYS';

/** A tag that a rule matches or excludes. Without a value it stands for the key with any value. */
export interface RuleTag {
  key: string;
  value: string | null;
}

export interface RetentionRule {
  ruleId: string;
  arn: string;
  /** The Name tag. */
  name: string | null;
  description: string | null;
  resourceType: RecycleBinResourceType;
  retentionDays: number | null;
  /** pending or available */
  status: string | null;
  /** Empty for a rule that covers every resource of the type. */
  resourceTags: RuleTag[];
  excludeResourceTags: RuleTag[];
  /** unlocked, locked or pending_unlock */
  lockState: string;
  unlockDelayDays: number | null;
  /** When a rule that is being unlocked can be changed and deleted again. */
  unlocksAt: string | null;
  tags: Ec2Tag[];
}

/** What can change after a rule was created. */
export interface RetentionRuleSettings {
  name?: string;
  description?: string;
  retentionDays: number;
  resourceTags: RuleTag[];
  excludeResourceTags: RuleTag[];
}

/**
 * Only what is present changes, so that a save undoes nothing that changed elsewhere. An empty name
 * or description removes it.
 */
export type RetentionRuleChanges = Partial<RetentionRuleSettings>;

export interface CreateRetentionRuleInput extends RetentionRuleSettings {
  resourceType: RecycleBinResourceType;
  /** Locks the rule from the start. */
  unlockDelayDays?: number;
  tags: Ec2Tag[];
}

function toRuleTags(tags: readonly ResourceTag[] | undefined): RuleTag[] {
  return (tags ?? []).map((tag) => ({
    key: tag.ResourceTagKey ?? '',
    value: tag.ResourceTagValue ?? null,
  }));
}

function fromRuleTags(tags: readonly RuleTag[]): ResourceTag[] {
  return tags.map(({ key, value }) => ({
    ResourceTagKey: key,
    ResourceTagValue: value ?? undefined,
  }));
}

function toRetentionPeriod(days: number): RetentionPeriod {
  return { RetentionPeriodValue: days, RetentionPeriodUnit: DAYS };
}

function toLockConfiguration(unlockDelayDays: number): LockConfiguration {
  return { UnlockDelay: { UnlockDelayValue: unlockDelayDays, UnlockDelayUnit: DAYS } };
}

function toTagMap(tags: readonly Ec2Tag[]): Record<string, string> {
  return Object.fromEntries(tags.map(({ key, value }) => [key, value]));
}

export function toRetentionRule(
  rule: GetRuleResponse,
  resourceType: RecycleBinResourceType,
  tags: Ec2Tag[],
): RetentionRule {
  return {
    ruleId: rule.Identifier ?? '',
    arn: rule.RuleArn ?? '',
    name: tags.find(({ key }) => key === NAME_TAG)?.value || null,
    description: rule.Description || null,
    resourceType,
    retentionDays: rule.RetentionPeriod?.RetentionPeriodValue ?? null,
    status: rule.Status ?? null,
    resourceTags: toRuleTags(rule.ResourceTags),
    excludeResourceTags: toRuleTags(rule.ExcludeResourceTags),
    // The emulator leaves the state out until a rule was locked once
    lockState: rule.LockState ?? 'unlocked',
    unlockDelayDays: rule.LockConfiguration?.UnlockDelay?.UnlockDelayValue ?? null,
    unlocksAt: rule.LockEndTime?.toISOString() ?? null,
    tags,
  };
}

export function createRetentionRulesService({ rbin }: Pick<Ec2Context, 'rbin'>) {
  async function readTags(arn: string | undefined): Promise<Ec2Tag[]> {
    const response = await rbin().send(new ListTagsForResourceCommand({ ResourceArn: arn }));
    return toTags(response.Tags);
  }

  async function getRule(ruleId: string): Promise<RetentionRule> {
    const rule = await rbin().send(new GetRuleCommand({ Identifier: ruleId }));
    return toRetentionRule(
      rule,
      rule.ResourceType as RecycleBinResourceType,
      await readTags(rule.RuleArn),
    );
  }

  async function listRuleIds(resourceType: RecycleBinResourceType): Promise<string[]> {
    const ruleIds: string[] = [];
    let nextToken: string | undefined;
    do {
      const page = await rbin().send(
        new ListRulesCommand({ ResourceType: resourceType, NextToken: nextToken }),
      );
      ruleIds.push(...(page.Rules ?? []).flatMap(({ Identifier: id }) => (id ? [id] : [])));
      nextToken = page.NextToken;
    } while (nextToken);
    return ruleIds;
  }

  /** ListRules covers one resource type and leaves the tags out, so each rule is read as well. */
  async function listRules(): Promise<RetentionRule[]> {
    const ruleIds = (await Promise.all(RECYCLE_BIN_RESOURCE_TYPES.map(listRuleIds))).flat();
    const rules = await Promise.all(
      ruleIds.map((ruleId) =>
        getRule(ruleId).catch((error: unknown) => {
          // Deleted since the list was read
          if (error instanceof ResourceNotFoundException) return null;
          throw error;
        }),
      ),
    );
    return rules.filter((rule) => rule !== null);
  }

  async function createRule(input: CreateRetentionRuleInput): Promise<string> {
    const tags = toTagMap(input.tags);
    if (input.name) tags[NAME_TAG] = input.name;
    const response = await rbin().send(
      new CreateRuleCommand({
        ResourceType: input.resourceType,
        Description: input.description || undefined,
        RetentionPeriod: toRetentionPeriod(input.retentionDays),
        ResourceTags: fromRuleTags(input.resourceTags),
        ExcludeResourceTags: fromRuleTags(input.excludeResourceTags),
        LockConfiguration:
          input.unlockDelayDays === undefined
            ? undefined
            : toLockConfiguration(input.unlockDelayDays),
        Tags: Object.entries(tags).map(([Key, Value]) => ({ Key, Value })),
      }),
    );
    return response.Identifier ?? '';
  }

  async function setTags(ruleId: string, tags: Ec2Tag[]): Promise<void> {
    const { RuleArn: arn } = await rbin().send(new GetRuleCommand({ Identifier: ruleId }));
    const { removedKeys, changedTags } = diffTags(toTagMap(await readTags(arn)), toTagMap(tags));
    if (removedKeys.length > 0) {
      await rbin().send(new UntagResourceCommand({ ResourceArn: arn, TagKeys: removedKeys }));
    }
    const changed = Object.entries(changedTags).map(([Key, Value]) => ({ Key, Value }));
    if (changed.length > 0) {
      await rbin().send(new TagResourceCommand({ ResourceArn: arn, Tags: changed }));
    }
  }

  async function setName(arn: string | undefined, name: string): Promise<void> {
    if (name) {
      const tag = { Key: NAME_TAG, Value: name };
      await rbin().send(new TagResourceCommand({ ResourceArn: arn, Tags: [tag] }));
      return;
    }
    await rbin().send(new UntagResourceCommand({ ResourceArn: arn, TagKeys: [NAME_TAG] }));
  }

  async function updateRule(ruleId: string, changes: RetentionRuleChanges): Promise<void> {
    const rule = await rbin().send(
      new UpdateRuleCommand({
        Identifier: ruleId,
        Description: changes.description,
        RetentionPeriod:
          changes.retentionDays === undefined
            ? undefined
            : toRetentionPeriod(changes.retentionDays),
        ResourceTags: changes.resourceTags && fromRuleTags(changes.resourceTags),
        ExcludeResourceTags:
          changes.excludeResourceTags && fromRuleTags(changes.excludeResourceTags),
      }),
    );
    if (changes.name !== undefined) await setName(rule.RuleArn, changes.name);
  }

  async function deleteRule(ruleId: string): Promise<void> {
    await rbin().send(new DeleteRuleCommand({ Identifier: ruleId }));
  }

  async function lockRule(ruleId: string, unlockDelayDays: number): Promise<void> {
    await rbin().send(
      new LockRuleCommand({
        Identifier: ruleId,
        LockConfiguration: toLockConfiguration(unlockDelayDays),
      }),
    );
  }

  /** Starts the unlock delay; the rule stays locked until it ends. */
  async function unlockRule(ruleId: string): Promise<void> {
    await rbin().send(new UnlockRuleCommand({ Identifier: ruleId }));
  }

  return {
    listRules,
    getRule,
    createRule,
    updateRule,
    deleteRule,
    lockRule,
    unlockRule,
    setTags,
  };
}
