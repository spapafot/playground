import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { isChangedSinceOpened } from '../../../../api/client';
import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../../shell/use-form-flash';
import { useDistributionPlans } from '../../lightsail-queries';
import { formatDistributionPrice, formatDistributionTransfer } from '../networking-format';
import { useUpdateDistributionBundle } from '../networking-queries';
import type { DistributionSummary } from '../networking-types';
import { type WafOutsidePlan, wafOutsidePlan } from '../waf-rule-groups';

/** What the chosen plan takes away, said before the change because it can't be undone. */
function LostProtectionAlert({ lost }: { lost: WafOutsidePlan }) {
  const isAll = lost.toTurnOff === 'all';
  const names = lost.ruleGroups.join(', ');

  return (
    <Alert
      type="warning"
      header={isAll ? 'WAF is turned off with this plan' : 'WAF rule groups are turned off'}
    >
      {isAll
        ? 'This plan does not include WAF, so it stops inspecting the requests.'
        : `These rule groups need the largest plan and stop blocking requests: ${names}. The others stay on.`}
      {isAll && names && ` These rule groups are turned off: ${names}.`}
      {names && ' Their settings are deleted.'}
      {' You can choose a larger plan again in the next billing cycle.'}
    </Alert>
  );
}

/**
 * "Change plan" (built without a capture): another plan from the distribution bundles, once
 * per billing cycle (ableToUpdateBundle turns false afterwards). Protection that the new plan does
 * not include goes off with the change, as Lightsail would refuse every later save otherwise.
 */
export function ChangePlanTab({ distribution }: { distribution: DistributionSummary }) {
  const plans = useDistributionPlans();
  const update = useUpdateDistributionBundle();
  const flash = useFormFlash('lightsail-change-plan');
  const [selectedBundleId, setSelectedBundleId] = useState<string | null>(null);
  const bundleId = selectedBundleId ?? distribution.bundleId;
  const canChange = distribution.ableToUpdateBundle;
  const isNewPlan = bundleId !== distribution.bundleId;
  const { waf } = distribution;
  const lost = isNewPlan ? wafOutsidePlan(waf, bundleId) : null;
  const [hasConflict, setConflict] = useState(false);
  const items = (plans.data ?? [])
    .filter((plan) => plan.isActive)
    .sort((first, second) => first.price - second.price)
    .map((plan) => ({
      value: plan.bundleId,
      label: formatDistributionPrice(plan),
      description: formatDistributionTransfer(plan),
      disabled: !canChange,
    }));

  function choosePlan(chosenId: string): void {
    setSelectedBundleId(chosenId);
    setConflict(false);
  }

  function save(): void {
    if (!bundleId) return;
    update.mutate(
      {
        name: distribution.name,
        bundleId,
        wafToTurnOff: lost?.toTurnOff,
        loaded: {
          isWafEnabled: waf.isEnabled,
          ruleGroups: waf.ruleGroups.map(({ name }) => name),
        },
      },
      {
        onSuccess: () => {
          flash.reportSuccess(`Changed the plan of ${distribution.name}.`);
          setSelectedBundleId(null);
          setConflict(false);
        },
        onError: (error) => {
          if (isChangedSinceOpened(error)) setConflict(true);
          // Also right when the plan was changed and only WAF is left to turn off
          else flash.reportFailure(error, 'The change of the plan was not completed');
        },
      },
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="You can change the plan of a distribution once per monthly billing cycle."
          actions={
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!canChange || !bundleId || !isNewPlan}
                loading={update.isPending}
                onClick={save}
              >
                Change plan
              </Button>
            </DoubleClickGuard>
          }
        >
          Change plan
        </Header>
      }
    >
      <SpaceBetween size="l">
        {!canChange && (
          <Alert type="info">
            This distribution&apos;s plan was already changed in this billing cycle, so it
            can&apos;t be changed again yet.
          </Alert>
        )}
        {plans.error ? (
          <ResourceErrorAlert
            error={plans.error}
            resourceLabel="the distribution plans"
            onRetry={() => void plans.refetch()}
          />
        ) : (
          <Tiles
            ariaLabel="Distribution plan"
            value={bundleId}
            onChange={({ detail }) => choosePlan(detail.value)}
            columns={3}
            items={items}
          />
        )}
        {hasConflict && (
          <Alert type="warning" header="WAF changed since you opened this page">
            The plan was not changed.{' '}
            {lost
              ? 'Read again what the plan turns off, and then change it.'
              : 'It turns nothing off now, so you can change it again.'}
          </Alert>
        )}
        {lost && <LostProtectionAlert lost={lost} />}
      </SpaceBetween>
    </Container>
  );
}
