import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useRef, useState } from 'react';

import { dialogFailure } from '../../../components/dialog-failure';
import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormModal } from '../../../components/FormModal';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceTable } from '../../../components/ResourceTable';
import { useFollowLink } from '../../../components/RouterLink';
import { useCopyText } from '../../../components/use-copy-text';
import { useNotifications } from '../../../shell/notifications';
import { ConfirmModal } from '../ConfirmModal';
import { findNameError } from '../fields/stream-rules';
import { formatStatus, formatStreamDate } from '../kinesis-format';
import { kinesisPaths } from '../kinesis-paths';
import {
  isActive,
  useDeregisterConsumer,
  useRegisterConsumer,
  useStreamConsumers,
} from '../kinesis-queries';
import type { DataStreamDetails, StreamConsumer } from '../kinesis-types';
import { StreamStatus } from '../StreamStatus';

// The last one takes the rest. Without a width, Cloudscape measures the columns only once, and after
// a page without the side navigation that is before the navigation takes its place again
const COLUMNS: TableProps.ColumnDefinition<StreamConsumer>[] = [
  {
    id: 'name',
    header: 'Consumer name',
    width: 420,
    minWidth: 180,
    cell: (consumer) => consumer.name,
    sortingField: 'name',
    isRowHeader: true,
  },
  {
    id: 'status',
    header: 'Registration status',
    width: 220,
    minWidth: 150,
    cell: (consumer) => <StreamStatus status={consumer.status} />,
    sortingField: 'status',
  },
  {
    id: 'sharingPolicy',
    header: 'Sharing policy',
    width: 180,
    minWidth: 150,
    cell: (consumer) => (consumer.hasSharingPolicy ? 'Yes' : 'No'),
    sortingField: 'hasSharingPolicy',
  },
  {
    id: 'createdAt',
    header: 'Registration date',
    minWidth: 150,
    cell: (consumer) => formatStreamDate(consumer.createdAt),
    sortingField: 'createdAt',
  },
];

/** "<name>:<registration time>", which the ARN ends with. */
function consumerIdOf({ arn }: StreamConsumer): string {
  return arn.slice(arn.lastIndexOf('/') + 1);
}

interface ConsumerDialogProps {
  streamName: string;
  onDismiss: () => void;
}

/** The console leads to the AWS documentation here. Built without a capture. */
function RegisterConsumerModal({ streamName, onDismiss }: ConsumerDialogProps) {
  const { notify } = useNotifications();
  const registration = useRegisterConsumer(streamName);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState('');
  const [showErrors, setShowErrors] = useState(false);
  const nameError = findNameError(name, 'consumer');

  function register(): void {
    setShowErrors(true);
    if (nameError) {
      if (fieldsRef.current) focusInvalidField(fieldsRef.current);
      return;
    }
    registration.mutate(name, {
      onSuccess: () => {
        notify({ type: 'success', content: `Consumer ${name} is being registered.` });
        onDismiss();
      },
    });
  }

  return (
    <FormModal
      header="Configure enhanced fan-out"
      saveLabel="Register consumer"
      saving={registration.isPending}
      error={dialogFailure(registration.error, 'Failed to register the consumer')}
      fieldsRef={fieldsRef}
      onSave={register}
      onDismiss={onDismiss}
    >
      <FormField
        label="Consumer name"
        description={`The application that reads ${streamName} uses the ARN of this consumer to subscribe to a shard.`}
        constraintText="Acceptable characters are uppercase and lowercase letters, numbers, underscores, hyphens and periods."
        errorText={showErrors ? nameError : undefined}
      >
        <Input
          value={name}
          placeholder="Enter name"
          ariaRequired
          onChange={({ detail }) => setName(detail.value)}
        />
      </FormField>
    </FormModal>
  );
}

function DeregisterConsumerModal({
  streamName,
  consumer,
  onDismiss,
}: ConsumerDialogProps & { consumer: StreamConsumer }) {
  return (
    <ConfirmModal
      title={`Deregister consumer ${consumer.name}?`}
      confirmLabel="Deregister"
      action={useDeregisterConsumer(streamName)}
      variables={consumerIdOf(consumer)}
      successText={`Consumer ${consumer.name} was deregistered.`}
      failureTitle={`Failed to deregister ${consumer.name}`}
      onDismiss={onDismiss}
    >
      Applications that use this consumer can no longer read from the data stream with enhanced
      fan-out.
    </ConfirmModal>
  );
}

export function ConsumersTab({ stream }: { stream: DataStreamDetails }) {
  const followLink = useFollowLink();
  const copyText = useCopyText();
  const query = useStreamConsumers(stream.name);
  const [isRegistering, setIsRegistering] = useState(false);
  const [consumerToRemove, setConsumerToRemove] = useState<StreamConsumer>();
  const registerButton = (
    <Button disabled={!isActive(stream)} onClick={() => setIsRegistering(true)}>
      Configure enhanced fan-out
    </Button>
  );

  return (
    <>
      <ResourceTable
        title="Consumers using enhanced fan-out"
        resourceLabel="consumers"
        variant="container"
        info={<InfoLink topic="Consumers using enhanced fan-out" />}
        description="Consumers with enhanced fan-out receive their own 2 MiB/second of read throughput per shard."
        query={query}
        columnDefinitions={COLUMNS}
        getKey={(consumer) => consumer.arn}
        getName={(consumer) => consumer.name}
        getSearchTexts={(consumer) => [consumer.name, formatStatus(consumer.status ?? '')]}
        isSelectable
        emptyTitle="No consumers"
        emptyDescription="No consumers using enhanced fan-out to display."
        emptyAction={registerButton}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              iconName="copy"
              disabled={!selected}
              onClick={() => selected && void copyText('ARN', selected.arn)}
            >
              Copy ARN
            </Button>
            <Button
              disabled={!selected || !isActive(selected)}
              onClick={() => setConsumerToRemove(selected)}
            >
              Deregister consumer
            </Button>
            <Button
              href={selected && kinesisPaths.sharingPolicy(stream.name, consumerIdOf(selected))}
              disabled={!selected || !isActive(selected)}
              onFollow={followLink}
            >
              {selected?.hasSharingPolicy ? 'Edit sharing policy' : 'Create sharing policy'}
            </Button>
            {registerButton}
          </SpaceBetween>
        )}
      />
      {isRegistering && (
        <RegisterConsumerModal streamName={stream.name} onDismiss={() => setIsRegistering(false)} />
      )}
      {consumerToRemove && (
        <DeregisterConsumerModal
          streamName={stream.name}
          consumer={consumerToRemove}
          onDismiss={() => setConsumerToRemove(undefined)}
        />
      )}
    </>
  );
}
