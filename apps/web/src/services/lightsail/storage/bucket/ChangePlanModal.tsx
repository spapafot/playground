import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { formatPrice, formatStorage, formatTransfer } from '../../lightsail-format';
import { useBucketBundles } from '../../lightsail-queries';
import { useUpdateBucketBundle } from '../storage-queries';
import type { BucketSummary } from '../storage-types';

interface ChangePlanModalProps {
  bucket: BucketSummary;
  onDismiss: () => void;
}

/** "Change plan" (built without a capture): the emulator allows one change per bucket. */
export function ChangePlanModal({ bucket, onDismiss }: ChangePlanModalProps) {
  const bundles = useBucketBundles();
  const updateBundle = useUpdateBucketBundle();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [bundleId, setBundleId] = useState(bucket.bundleId);
  const plans = (bundles.data ?? [])
    .filter((bundle) => bundle.isActive)
    .sort((first, second) => first.price - second.price);

  function confirm(): void {
    if (!bundleId) return;
    updateBundle.mutate(
      { name: bucket.name, bundleId },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Changed the plan of ${bucket.name}.` });
          onDismiss();
        },
        onError: (error) => reportError(error, `Failed to change the plan of ${bucket.name}`),
      },
    );
  }

  return (
    <Modal
      visible
      size="large"
      header="Change plan"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <DoubleClickGuard>
              <Button
                variant="primary"
                disabled={!bundleId || bundleId === bucket.bundleId}
                loading={updateBundle.isPending}
                onClick={confirm}
              >
                Change plan
              </Button>
            </DoubleClickGuard>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Alert type="info">
          You can change the plan of a bucket only once in a monthly billing cycle.
        </Alert>
        <Tiles
          ariaLabel="Storage plan"
          value={bundleId}
          onChange={({ detail }) => setBundleId(detail.value)}
          columns={3}
          items={plans.map((plan) => ({
            value: plan.bundleId,
            label: `${formatStorage(plan.storagePerMonthInGb)}${plan.bundleId === bucket.bundleId ? ' (current)' : ''}`,
            description: `${formatPrice(plan.price)} USD per month · Transfer ${formatTransfer(plan.transferPerMonthInGb)}`,
          }))}
        />
      </SpaceBetween>
    </Modal>
  );
}
