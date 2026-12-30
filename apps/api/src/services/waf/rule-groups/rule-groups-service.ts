import {
  CreateRuleGroupCommand,
  DeleteRuleGroupCommand,
  GetRuleGroupCommand,
  ListRuleGroupsCommand,
  type RuleGroup,
  type RuleGroupSummary,
  type Scope,
  UpdateRuleGroupCommand,
  type UpdateRuleGroupCommandInput,
} from '@aws-sdk/client-wafv2';
import { changedSinceOpenedError } from '../../shared/loaded-state.js';
import { readEach } from '../../shared/read-each.js';
import { type RuleJson, toWafJson, type WafJson } from '../rule-json.js';
import { addRules } from '../rules/rule-changes.js';
import { saveWithLock, type LockedState } from '../save-with-lock.js';
import { mergeDescription } from '../sets/merge-description.js';
import {
  forBothScopes,
  type GetWafClient,
  isNonexistentItem,
  listAllPages,
  toDescriptionInput,
  toKeyInput,
  type WafKey,
  withoutMembers,
} from '../waf-common.js';

/** What GetRuleGroup answers and UpdateRuleGroup doesn't take. */
const READ_ONLY_MEMBERS = [
  'ARN',
  'Capacity',
  'LabelNamespace',
  'AvailableLabels',
  'ConsumedLabels',
] as const satisfies readonly (keyof RuleGroup)[];

export interface RuleGroupDto {
  id: string;
  name: string;
  arn: string;
  scope: Scope;
  description: string | null;
}

export interface RuleGroupRowDto extends RuleGroupDto {
  ruleCount: number;
  capacity: number;
}

export interface RuleGroupDetailDto extends RuleGroupDto {
  /** The whole rule group as WAF stores it. */
  document: WafJson;
}

export interface CreateRuleGroupInput {
  name: string;
  scope: Scope;
  description: string | null;
  capacity: number;
  metricName: string;
  rules: RuleJson[];
}

export interface RuleGroupSettings {
  description: string | null;
  metricName: string;
}

export interface RuleGroupSettingsEdit extends RuleGroupSettings {
  /** What the form was opened with. */
  loaded: RuleGroupSettings;
}

export type RuleGroupChange = (ruleGroup: RuleGroup) => RuleGroup;

export function toRuleGroup(ruleGroup: RuleGroupSummary | RuleGroup, scope: Scope): RuleGroupDto {
  return {
    id: ruleGroup.Id ?? '',
    name: ruleGroup.Name ?? '',
    arn: ruleGroup.ARN ?? '',
    scope,
    description: ruleGroup.Description || null,
  };
}

function toUpdateInput(
  ruleGroup: RuleGroup,
  key: WafKey,
  lockToken: string | undefined,
): UpdateRuleGroupCommandInput {
  return {
    ...withoutMembers(ruleGroup, READ_ONLY_MEMBERS),
    ...toKeyInput(key),
    VisibilityConfig: ruleGroup.VisibilityConfig,
    Description: toDescriptionInput(ruleGroup.Description),
    LockToken: lockToken,
  };
}

function changeSettings(
  ruleGroup: RuleGroup,
  subject: string,
  edit: RuleGroupSettingsEdit,
): RuleGroup {
  const { VisibilityConfig: visibility } = ruleGroup;
  const changed = {
    ...ruleGroup,
    Description: mergeDescription(subject, ruleGroup.Description, edit),
  };
  const isRenamed = edit.metricName !== edit.loaded.metricName;
  if (!isRenamed || !visibility || visibility.MetricName === edit.metricName) return changed;
  if (visibility.MetricName !== edit.loaded.metricName) {
    throw changedSinceOpenedError(`The metric name of ${subject}`);
  }
  return { ...changed, VisibilityConfig: { ...visibility, MetricName: edit.metricName } };
}

export function createRuleGroupsService(getClient: GetWafClient) {
  async function readRuleGroup(key: WafKey): Promise<LockedState<RuleGroup>> {
    const answer = await getClient().send(new GetRuleGroupCommand(toKeyInput(key)));
    return { state: answer.RuleGroup ?? ({} as RuleGroup), lockToken: answer.LockToken };
  }

  /** The only way to change a rule group: puts `change` on top of a fresh read. */
  function saveRuleGroup(key: WafKey, change: RuleGroupChange): Promise<void> {
    return saveWithLock(
      {
        subject: `Rule group ${key.name}`,
        read: () => readRuleGroup(key),
        write: (ruleGroup, lockToken) =>
          getClient().send(new UpdateRuleGroupCommand(toUpdateInput(ruleGroup, key, lockToken))),
      },
      change,
    );
  }

  const listSummaries = () =>
    forBothScopes((scope) =>
      listAllPages(async (page) => {
        const answer = await getClient().send(new ListRuleGroupsCommand({ Scope: scope, ...page }));
        const items = answer.RuleGroups?.map((group) => toRuleGroup(group, scope));
        return { items, nextMarker: answer.NextMarker };
      }),
    );

  return {
    async listRuleGroups(): Promise<RuleGroupRowDto[]> {
      const rows = await readEach(await listSummaries(), async (summary) => {
        try {
          const { state } = await readRuleGroup(summary);
          const { Rules: rules = [], Capacity: capacity = 0 } = state;
          return [{ ...summary, ruleCount: rules.length, capacity }];
        } catch (error) {
          // Deleted since the list was read
          if (isNonexistentItem(error)) return [];
          throw error;
        }
      });
      return rows.flat();
    },

    async getRuleGroup(key: WafKey): Promise<RuleGroupDetailDto> {
      const { state } = await readRuleGroup(key);
      return { ...toRuleGroup(state, key.scope), document: toWafJson(state) };
    },

    async createRuleGroup(input: CreateRuleGroupInput): Promise<RuleGroupDto> {
      const { Summary: summary = {} } = await getClient().send(
        new CreateRuleGroupCommand({
          Name: input.name,
          Scope: input.scope,
          Description: toDescriptionInput(input.description),
          Capacity: input.capacity,
          VisibilityConfig: {
            CloudWatchMetricsEnabled: true,
            SampledRequestsEnabled: true,
            MetricName: input.metricName,
          },
          Rules: addRules(input.rules),
        }),
      );
      return toRuleGroup(summary, input.scope);
    },

    readRuleGroup,
    saveRuleGroup,

    changeSettings(key: WafKey, edit: RuleGroupSettingsEdit): Promise<void> {
      const subject = `rule group ${key.name}`;
      return saveRuleGroup(key, (ruleGroup) => changeSettings(ruleGroup, subject, edit));
    },

    /** Refused while a web ACL uses it. */
    async deleteRuleGroup(key: WafKey): Promise<void> {
      const { lockToken } = await readRuleGroup(key);
      await getClient().send(
        new DeleteRuleGroupCommand({ ...toKeyInput(key), LockToken: lockToken }),
      );
    },
  };
}

export type RuleGroupsService = ReturnType<typeof createRuleGroupsService>;
