import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import {
  type DateTimeValue,
  fromIso,
  isDateTimeComplete,
  utcToIso,
} from '../../../components/date-time-value';
import { DateTimeField } from '../../../components/DateTimeField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { useTopic, useUpdateSubscription } from '../sns-queries';
import type { SubscriptionDetail } from '../sns-types';
import { replayPolicyText, replayRangeOf } from './archive-policy';

type ReplayEnd = 'latest' | 'custom';

const INCOMPLETE_DATE_TEXT = 'Enter a date and a time.';

function replayEndError(
  endMode: ReplayEnd,
  start: DateTimeValue,
  end: DateTimeValue,
): string | null {
  if (endMode === 'latest') return null;
  if (!isDateTimeComplete(end)) return INCOMPLETE_DATE_TEXT;
  // Both are UTC values, so their ISO texts compare in time order
  const isAfterStart = !isDateTimeComplete(start) || utcToIso(end) > utcToIso(start);
  return isAfterStart ? null : 'The end time must come after the start time.';
}

interface ReplayModalProps {
  subscription: SubscriptionDetail;
  onDismiss: () => void;
}

/** Start or edit a replay of a FIFO topic's archived messages. Built without a capture. */
export function ReplayModal({ subscription, onDismiss }: ReplayModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateSubscription = useUpdateSubscription(subscription.arn ?? '');
  const { data: topic } = useTopic(subscription.topicArn);
  const existingRange = replayRangeOf(subscription);
  const [typedStart, setTypedStart] = useState<DateTimeValue | null>(
    existingRange ? fromIso(existingRange.startingPoint) : null,
  );
  const [end, setEnd] = useState(fromIso(existingRange?.endingPoint));
  const [endMode, setEndMode] = useState<ReplayEnd>(
    existingRange?.endingPoint ? 'custom' : 'latest',
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);

  // The archive's first message is the natural start; it is known once the topic has loaded
  const start = typedStart ?? fromIso(topic?.archiveBeginsAt);
  const startError = isDateTimeComplete(start) ? null : INCOMPLETE_DATE_TEXT;
  const endError = replayEndError(endMode, start, end);

  function startReplay(): void {
    setHasSubmitted(true);
    if (startError || endError) return;
    const replayPolicy = replayPolicyText({
      startingPoint: utcToIso(start),
      endingPoint: endMode === 'custom' ? utcToIso(end) : null,
    });
    updateSubscription.mutate(
      { attributes: { ReplayPolicy: replayPolicy } },
      {
        onSuccess: () => notify({ type: 'success', content: 'Replay started successfully.' }),
        onError: (error) => reportError(error, 'Failed to start the replay'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <Modal
      visible
      header={existingRange ? 'Edit existing replay' : 'Start replay'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateSubscription.isPending} onClick={startReplay}>
              Start replay
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          Amazon SNS sends the archived messages of this time frame to the subscription again.
          {topic?.archiveBeginsAt &&
            ` The archive starts at ${formatDateTime(topic.archiveBeginsAt)}.`}
        </Box>
        <DateTimeField
          label="Start date and time"
          value={start}
          constraintText="UTC"
          errorText={hasSubmitted ? startError : null}
          onChange={setTypedStart}
        />
        <RadioGroup
          ariaLabel="End of the replay"
          value={endMode}
          items={[
            {
              value: 'latest',
              label: 'No end date and time',
              description: 'The subscription keeps receiving new messages after the replay.',
            },
            { value: 'custom', label: 'Set an end date and time' },
          ]}
          onChange={({ detail }) => setEndMode(detail.value as ReplayEnd)}
        />
        {endMode === 'custom' && (
          <DateTimeField
            label="End date and time"
            value={end}
            constraintText="UTC"
            errorText={hasSubmitted ? endError : null}
            onChange={setEnd}
          />
        )}
      </SpaceBetween>
    </Modal>
  );
}
