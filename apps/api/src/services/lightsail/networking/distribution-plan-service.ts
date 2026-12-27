import {
  type LightsailDistribution,
  UpdateDistributionBundleCommand,
} from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import { LightsailRequestError } from '../instances/lightsail-request-error.js';
import type { LightsailContext } from '../lightsail-context.js';
import { setWafEnabled, turnOffWafRuleGroups } from './distribution-waf-service.js';
import { readDistribution } from './distributions-service.js';
import type { DistributionBundleInput } from './networking-schemas.js';

type StoredWaf = LightsailDistribution['waf'];

/** The WAF rule groups of the smaller plans; the first has no WAF. The largest plan has all. */
const RULE_GROUPS_OF_PLANS: Partial<Record<string, readonly string[]>> = {
  small_1_0: [],
  medium_1_0: [
    'AWSManagedRulesCommonRuleSet',
    'AWSManagedRulesKnownBadInputsRuleSet',
    'AWSManagedRulesAnonymousIpList',
  ],
};

/** Refuses when other protection is on than the page named, as some of it goes off for good. */
function assertLoadedWaf(
  distributionName: string,
  waf: StoredWaf,
  loaded: NonNullable<DistributionBundleInput['loaded']>,
): void {
  const current = {
    isWafEnabled: waf?.isWafEnabled ?? false,
    ruleGroups: (waf?.wafRules ?? []).map(({ name = '' }) => name).sort(),
  };
  const opened = { ...loaded, ruleGroups: [...loaded.ruleGroups].sort() };
  assertLoadedState(`WAF of ${distributionName}`, opened, current);
}

/** Refuses a plan that would leave more on than it includes, unless that is turned off with it. */
function assertWafFitsPlan(
  distributionName: string,
  waf: StoredWaf,
  { bundleId, wafToTurnOff }: DistributionBundleInput,
): void {
  const offered = RULE_GROUPS_OF_PLANS[bundleId];
  if (!waf?.isWafEnabled || !offered || wafToTurnOff === 'all') return;
  if (offered.length === 0) {
    throw new LightsailRequestError(
      'OperationFailureException',
      `WAF is on for ${distributionName}, and the plan ${bundleId} does not include it. Turn WAF off together with the change.`,
    );
  }
  const left = (waf.wafRules ?? [])
    .map(({ name = '' }) => name)
    .filter((name) => !offered.includes(name) && !wafToTurnOff?.includes(name));
  if (left.length === 0) return;
  throw new LightsailRequestError(
    'OperationFailureException',
    `The plan ${bundleId} does not include these WAF rule groups of ${distributionName}: ${left.join(', ')}. Turn them off together with the change.`,
  );
}

/**
 * Allowed once per billing cycle; afterwards ableToUpdateBundle is false and this is a 409.
 * Lightsail keeps the protection that the new plan does not offer, and then refuses every later
 * change of the distribution. So it goes off right after the plan, which is the step that can be
 * refused.
 */
export async function updateDistributionBundle(
  context: LightsailContext,
  distributionName: string,
  input: DistributionBundleInput,
): Promise<void> {
  const { bundleId, wafToTurnOff, loaded } = input;
  const { waf } = await readDistribution(context, distributionName);
  if (loaded) assertLoadedWaf(distributionName, waf, loaded);
  assertWafFitsPlan(distributionName, waf, input);
  await context
    .lightsail()
    .send(new UpdateDistributionBundleCommand({ distributionName, bundleId }));
  if (!wafToTurnOff) return;
  await afterFinalStep(
    `The plan of ${distributionName} was changed, but WAF is as it was. Turn off on the Security tab what the plan does not include.`,
    () =>
      wafToTurnOff === 'all'
        ? setWafEnabled(context, distributionName, false)
        : turnOffWafRuleGroups(context, distributionName, wafToTurnOff),
  );
}
