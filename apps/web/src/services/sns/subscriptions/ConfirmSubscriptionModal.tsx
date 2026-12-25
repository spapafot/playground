import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import { type FormEvent, useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { FormModal } from '../../../components/FormModal';
import { useNotifications } from '../../../shell/notifications';
import { useConfirmSubscription } from '../sns-queries';
import type { SubscriptionSummary } from '../sns-types';
import { readConfirmationToken } from './confirmation-token';

interface ConfirmSubscriptionModalProps {
  subscription: SubscriptionSummary;
  onDismiss: () => void;
}

/** The dialog's texts are built without a capture. */
export function ConfirmSubscriptionModal({
  subscription,
  onDismiss,
}: ConfirmSubscriptionModalProps) {
  const { notify } = useNotifications();
  const confirmSubscription = useConfirmSubscription();
  const [text, setText] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const token = readConfirmationToken(text);

  function confirm(): void {
    setHasSubmitted(true);
    if (!token) return;
    confirmSubscription.mutate(
      { topicArn: subscription.topicArn, token },
      {
        onSuccess: () => {
          notify({ type: 'success', content: 'Subscription confirmed successfully.' });
          onDismiss();
        },
      },
    );
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    confirm();
  }

  return (
    <FormModal
      header="Confirm subscription"
      saveLabel="Confirm subscription"
      saving={confirmSubscription.isPending}
      error={dialogFailure(confirmSubscription.error, 'Failed to confirm the subscription')}
      onSave={confirm}
      onDismiss={onDismiss}
    >
      <form onSubmit={submit}>
        <FormField
          label="Enter the subscription confirmation URL"
          description={`The SubscribeURL or the Token of the message Amazon SNS sent to ${subscription.endpoint}.`}
          constraintText="AWS Emulator sends this message only to endpoints that it serves itself, such as a Lambda function URL. No email leaves the emulator."
          errorText={hasSubmitted && !token ? 'Enter a confirmation URL or token.' : null}
        >
          <Input value={text} onChange={({ detail }) => setText(detail.value)} />
        </FormField>
      </form>
    </FormModal>
  );
}
