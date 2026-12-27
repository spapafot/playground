import { UpdateDistributionCommand, type WafRule } from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { toWafRuleGroup } from './distribution-waf.js';
import { readDistribution } from './distributions-service.js';
import type { SaveWafRuleGroupInput } from './networking-schemas.js';

/** Starts with no rule group. Disabling deletes the rule groups and their settings. */
export async function setWafEnabled(
  context: LightsailContext,
  distributionName: string,
  isEnabled: boolean,
): Promise<void> {
  await context
    .lightsail()
    .send(new UpdateDistributionCommand({ distributionName, enableWaf: isEnabled }));
}

async function saveRuleGroups(
  context: LightsailContext,
  distributionName: string,
  wafRules: WafRule[],
): Promise<void> {
  await context.lightsail().send(new UpdateDistributionCommand({ distributionName, wafRules }));
}

/**
 * Turns a rule group on or replaces its settings. The API takes only the whole list, so the other
 * rule groups come from a fresh read. `loaded` is the rule group as the page showed it, null when
 * it was off.
 */
export async function saveWafRuleGroup(
  context: LightsailContext,
  distributionName: string,
  name: string,
  { loaded, ...settings }: SaveWafRuleGroupInput,
): Promise<void> {
  const { waf } = await readDistribution(context, distributionName);
  const stored = waf?.wafRules ?? [];
  const index = stored.findIndex((rule) => rule.name === name);
  const current = stored[index];
  assertLoadedState(
    `The rule group ${name} of ${distributionName}`,
    loaded,
    current ? toWafRuleGroup(current) : null,
  );
  if (!waf?.isWafEnabled) {
    throw new LightsailRequestError(
      'OperationFailureException',
      `WAF is off for ${distributionName}. Enable it before you turn on a rule group.`,
    );
  }
  const saved: WafRule = { name, ...settings };
  await saveRuleGroups(
    context,
    distributionName,
    current ? stored.with(index, saved) : [...stored, saved],
  );
}

/**
 * One request for all of them: while a rule group is on that the plan does not offer, every list
 * that still has it is refused.
 */
export async function turnOffWafRuleGroups(
  context: LightsailContext,
  distributionName: string,
  names: readonly string[],
): Promise<void> {
  const { waf } = await readDistribution(context, distributionName);
  const stored = waf?.wafRules ?? [];
  const kept = stored.filter((rule) => !names.includes(rule.name ?? ''));
  if (kept.length < stored.length) await saveRuleGroups(context, distributionName, kept);
}
