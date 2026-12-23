import { request } from '../../../api/client';
import type { RecycleBinResourceType } from '../ec2-paths';
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** Mirrors of the DTOs of /api/ec2/recycle-bin. */
export interface RuleTag {
  key: string;
  /** Null for a tag without a value. */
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

export interface RetentionRuleSettings {
  name?: string;
  description?: string;
  retentionDays: number;
  resourceTags: RuleTag[];
  excludeResourceTags: RuleTag[];
}

/** What the user changed since the form loaded; an empty name or description removes it. */
export type RetentionRuleChanges = Partial<RetentionRuleSettings>;

export interface CreateRetentionRuleInput extends RetentionRuleSettings {
  resourceType: RecycleBinResourceType;
  /** Locks the rule from the start. */
  unlockDelayDays?: number;
  tags: Ec2Tag[];
}

export interface RecycledResource {
  resourceId: string;
  resourceType: RecycleBinResourceType;
  /** The name of an AMI. */
  name: string | null;
  description: string | null;
  /** The volume of a snapshot. */
  volumeId: string | null;
  sizeGiB: number | null;
  enteredAt: string | null;
  exitsAt: string | null;
}

const RULES_PATH = '/ec2/recycle-bin/rules';
const RESOURCES_PATH = '/ec2/recycle-bin/resources';

function rulePath(ruleId: string, suffix = ''): string {
  return `${RULES_PATH}/${encodeURIComponent(ruleId)}${suffix}`;
}

export const recycleBinApi = {
  listRules: async (): Promise<RetentionRule[]> =>
    (await request<{ rules: RetentionRule[] }>(RULES_PATH)).rules,

  getRule: async (ruleId: string): Promise<RetentionRule> =>
    (await request<{ rule: RetentionRule }>(rulePath(ruleId))).rule,

  createRule: async (input: CreateRetentionRuleInput): Promise<string> =>
    (await request<{ rule: { ruleId: string } }>(RULES_PATH, { method: 'POST', body: input })).rule
      .ruleId,

  updateRule: (ruleId: string, changes: RetentionRuleChanges): Promise<void> =>
    request<void>(rulePath(ruleId), { method: 'PATCH', body: changes }),

  deleteRule: (ruleId: string): Promise<void> =>
    request<void>(rulePath(ruleId), { method: 'DELETE' }),

  lockRule: (ruleId: string, unlockDelayDays: number): Promise<void> =>
    request<void>(rulePath(ruleId, '/lock'), { method: 'PUT', body: { unlockDelayDays } }),

  unlockRule: (ruleId: string): Promise<void> =>
    request<void>(rulePath(ruleId, '/lock'), { method: 'DELETE' }),

  setTags: (ruleId: string, tags: Ec2Tag[]): Promise<void> =>
    request<void>(rulePath(ruleId, '/tags'), { method: 'PUT', body: { tags } }),

  listResources: async (resourceType: RecycleBinResourceType): Promise<RecycledResource[]> =>
    (
      await request<{ resources: RecycledResource[] }>(
        `${RESOURCES_PATH}?resourceType=${resourceType}`,
      )
    ).resources,

  restoreResource: ({ resourceType, resourceId }: RecycledResource): Promise<void> =>
    request<void>(`${RESOURCES_PATH}/${resourceType}/${encodeURIComponent(resourceId)}/restore`, {
      method: 'POST',
    }),
};
