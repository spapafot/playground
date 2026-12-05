import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useDistributionPlans } from '../../lightsail-queries';
import { formatDistributionPrice, formatDistributionTransfer } from '../networking-format';
import { useUpdateDistributionBundle } from '../networking-queries';
import type { DistributionSummary } from '../networking-types';

/**
 * "Change plan" (built without a capture): another plan from the distribution bundles, once
 * per billing cycle (ableToUpdateBundle turns false afterwards).
 */
export function ChangePlanTab({ distribution }: { distribution: DistributionSummary }) {
  const plans = useDistributionPlans();
  const update = useUpdateDistributionBundle();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [selectedBundleId, setSelectedBundleId] = useState<string | null>(null);
  const bundleId = selectedBundleId ?? distribution.bundleId;
  const canChange = distribution.ableToUpdateBundle;
  const items = (plans.data ?? [])
    .filter((plan) => plan.isActive)
    .sort((first, second) => first.price - second.price)
    .map((plan) => ({
      value: plan.bundleId,
      label: formatDistributionPrice(plan),
      description: formatDistributionTransfer(plan),
      disabled: !canChange,
    }));

  function save(): void {
    if (!bundleId) return;
    update.mutate(
      { name: distribution.name, bundleId },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Changed the plan of ${distribution.name}.` });
          setSelectedBundleId(null);
        },
        onError: (error) => reportError(error, 'Failed to change the plan'),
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
            <Button
              variant="primary"
              disabled={!canChange || !bundleId || bundleId === distribution.bundleId}
              loading={update.isPending}
              onClick={save}
            >
              Change plan
            </Button>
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
            onChange={({ detail }) => setSelectedBundleId(detail.value)}
            columns={3}
            items={items}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
