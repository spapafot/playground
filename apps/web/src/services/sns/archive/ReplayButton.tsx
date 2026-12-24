import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useUpdateSubscription } from '../sns-queries';
import type { SubscriptionDetail } from '../sns-types';
import { replayRangeOf } from './archive-policy';
import { ReplayModal } from './ReplayModal';

/** The "Replay" menu of a FIFO topic's subscription. */
export function ReplayButton({ subscription }: { subscription: SubscriptionDetail }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateSubscription = useUpdateSubscription(subscription.arn ?? '');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const hasReplay = replayRangeOf(subscription) !== null;

  function stopReplay(): void {
    updateSubscription.mutate(
      { attributes: { ReplayPolicy: '' } },
      {
        onSuccess: () => notify({ type: 'success', content: 'Replay stopped successfully.' }),
        onError: (error) => reportError(error, 'Failed to stop the replay'),
      },
    );
  }

  return (
    <>
      <ButtonDropdown
        loading={updateSubscription.isPending}
        items={[
          { id: 'start', text: 'Start replay', disabled: hasReplay },
          { id: 'edit', text: 'Edit existing replay', disabled: !hasReplay },
          { id: 'stop', text: 'Stop replay', disabled: !hasReplay },
        ]}
        onItemClick={({ detail }) => (detail.id === 'stop' ? stopReplay() : setIsModalOpen(true))}
      >
        Replay
      </ButtonDropdown>
      {isModalOpen && (
        <ReplayModal subscription={subscription} onDismiss={() => setIsModalOpen(false)} />
      )}
    </>
  );
}
