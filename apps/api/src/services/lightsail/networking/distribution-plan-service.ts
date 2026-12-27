import { UpdateDistributionBundleCommand } from '@aws-sdk/client-lightsail';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { afterFinalStep } from '../../shared/reported-rollback.js';
import type { LightsailContext } from '../lightsail-context.js';
import { setWafEnabled, turnOffWafRuleGroups } from './distribution-waf-service.js';
import { readDistribution } from './distributions-service.js';
import type { DistributionBundleInput } from './networking-schemas.js';

/** Refuses when other protection is on than the page named, as some of it goes off for good. */
async function assertLoadedWaf(
  context: LightsailContext,
  distributionName: string,
  loaded: NonNullable<DistributionBundleInput['loaded']>,
): Promise<void> {
  const { waf } = await readDistribution(context, distributionName);
  const current = {
    isWafEnabled: waf?.isWafEnabled ?? false,
    ruleGroups: (waf?.wafRules ?? []).map(({ name = '' }) => name).sort(),
  };
  const opened = { ...loaded, ruleGroups: [...loaded.ruleGroups].sort() };
  assertLoadedState(`WAF of ${distributionName}`, opened, current);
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
  { bundleId, wafToTurnOff, loaded }: DistributionBundleInput,
): Promise<void> {
  if (loaded) await assertLoadedWaf(context, distributionName, loaded);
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
