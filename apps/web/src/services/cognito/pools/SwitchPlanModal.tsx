import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { useNotifications } from '../../../shell/notifications';
import type { UserPoolDetail } from '../cognito-types';
import { formatTier } from './pool-names';
import { useSetFeaturePlan } from './pools-queries';
import type { SwitchableTier } from './pools-types';

export function SwitchPlanModal({
  pool,
  tier,
  onDismiss,
}: {
  pool: UserPoolDetail;
  tier: SwitchableTier;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const switchPlan = useSetFeaturePlan();
  const planName = formatTier(tier);

  function confirm(): void {
    switchPlan.mutate(
      { poolId: pool.id, value: tier },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `User pool ${pool.name} switched to the ${planName} plan.`,
          });
          onDismiss();
        },
      },
    );
  }

  return (
    <Modal
      visible
      header={`Switch to ${planName}?`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={switchPlan.isPending} onClick={confirm}>
              Switch to {planName}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="m">
        <Box variant="p">
          The user pool <b>{pool.name}</b> moves from the {formatTier(pool.tier)} plan to the{' '}
          {planName} plan. The plan applies only to this user pool.
        </Box>
        {switchPlan.error && (
          <Alert type="error" header={`Failed to switch to ${planName}`}>
            {switchPlan.error.message}
          </Alert>
        )}
      </SpaceBetween>
    </Modal>
  );
}
