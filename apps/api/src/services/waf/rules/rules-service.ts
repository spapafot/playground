import { CheckCapacityCommand, DeleteIPSetCommand, type Scope } from '@aws-sdk/client-wafv2';
import { readEach } from '../../shared/read-each.js';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { fromRuleJson, type RuleJson, type WafJson } from '../rule-json.js';
import type { CreatedIpSetDto, CreateIpSetInput, IpSetsService } from '../sets/ip-sets.js';
import { type GetWafClient, toKeyInput, type WafKey } from '../waf-common.js';
import {
  addRule,
  deleteResponseBody,
  deleteRule,
  duplicateError,
  type OrderEdit,
  putResponseBody,
  replaceRule,
  reorderRules,
  type ResponseBodyEdit,
  type RuleEdit,
  type RuleHolder,
} from './rule-changes.js';

/** Stands for the ARN of the IP set that is created with the rule. */
export const NEW_IP_SET_ARN = 'new-ip-set';

/** Where the rules are: a web ACL or a rule group. */
export interface RuleStore {
  read: (key: WafKey) => Promise<RuleHolder>;
  save: (
    key: WafKey,
    change: <Holder extends RuleHolder>(holder: Holder) => Holder,
  ) => Promise<void>;
}

export type NewIpSet = Pick<CreateIpSetInput, 'name' | 'addressVersion' | 'addresses'>;

export interface NewRule {
  rule: RuleJson;
  /** An IP set for the addresses that were typed into the rule form. */
  newIpSet?: NewIpSet;
}

function withIpSetArn<Json>(json: Json, arn: string): Json {
  if (Array.isArray(json)) return json.map((entry) => withIpSetArn(entry, arn)) as Json;
  if (typeof json !== 'object' || json === null) return json;
  return Object.fromEntries(
    Object.entries(json as WafJson).map(([name, member]) =>
      name === 'ARN' && member === NEW_IP_SET_ARN ? [name, arn] : [name, withIpSetArn(member, arn)],
    ),
  ) as Json;
}

export function createRulesService(
  getClient: GetWafClient,
  store: RuleStore,
  { createIpSet }: Pick<IpSetsService, 'createIpSet'>,
) {
  /** The set stays when its rule is deleted, and it may belong to a rule of another web ACL. */
  async function createSetOfRule(input: CreateIpSetInput): Promise<CreatedIpSetDto> {
    try {
      return await createIpSet(input);
    } catch (error) {
      if (!(error instanceof Error) || error.name !== 'WAFDuplicateItemException') throw error;
      throw duplicateError(
        `An IP set with the name ${input.name} already exists. Choose it in the rule, or give the rule another name.`,
      );
    }
  }

  return {
    /** When the rule can't be added, the IP set goes too. */
    async addRule(key: WafKey, { rule, newIpSet }: NewRule): Promise<void> {
      if (!newIpSet) return store.save(key, (holder) => addRule(holder, rule));
      const leftoverText = `The new IP set ${newIpSet.name} could not be deleted again.`;
      return withReportedRollback(leftoverText, async (onFailure) => {
        const ipSet = await createSetOfRule({ ...newIpSet, scope: key.scope, description: null });
        onFailure(() =>
          getClient().send(
            new DeleteIPSetCommand({ ...toKeyInput(ipSet), LockToken: ipSet.lockToken }),
          ),
        );
        const finishedRule = withIpSetArn(rule, ipSet.arn);
        await store.save(key, (holder) => addRule(holder, finishedRule));
      });
    },

    replaceRule: (key: WafKey, edit: RuleEdit) =>
      store.save(key, (holder) => replaceRule(holder, edit)),

    deleteRule: (key: WafKey, name: string) =>
      store.save(key, (holder) => deleteRule(holder, name)),

    reorderRules: (key: WafKey, edit: OrderEdit) =>
      store.save(key, (holder) => reorderRules(holder, edit)),

    putResponseBody: (key: WafKey, name: string, edit: ResponseBodyEdit) =>
      store.save(key, (holder) => putResponseBody(holder, name, edit)),

    deleteResponseBody: (key: WafKey, name: string) =>
      store.save(key, (holder) => deleteResponseBody(holder, name)),

    /** The capacity of each rule by its name; null for one that WAF can't count alone. */
    async listCapacities(key: WafKey): Promise<Record<string, number | null>> {
      const { Rules: rules = [] } = await store.read(key);
      const capacities = await readEach(rules, async (rule) => {
        const { Capacity: capacity } = await getClient()
          .send(new CheckCapacityCommand({ Scope: key.scope, Rules: [rule] }))
          .catch(() => ({ Capacity: undefined }));
        return [rule.Name ?? '', capacity ?? null] as const;
      });
      return Object.fromEntries(capacities);
    },
  };
}

export type RulesService = ReturnType<typeof createRulesService>;

/** What rules cost before they are saved. WAF refuses rules that it couldn't save. */
export async function checkCapacity(
  getClient: GetWafClient,
  scope: Scope,
  rules: readonly RuleJson[],
): Promise<number> {
  const { Capacity: capacity = 0 } = await getClient().send(
    new CheckCapacityCommand({
      Scope: scope,
      Rules: rules.map((rule, index) => fromRuleJson({ ...rule, Priority: index })),
    }),
  );
  return capacity;
}
