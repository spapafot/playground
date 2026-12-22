import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import { useState, type FormEvent } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useChangeKinesisDestination, useKinesisDestinations } from '../../dynamodb-queries';
import type { CreationTimePrecision, KinesisDestination, TableDetail } from '../../dynamodb-types';

const KINESIS_STREAM_ARN =
  /^arn:aws[a-z-]*:kinesis:[a-z0-9-]+:\d{12}:stream\/[A-Za-z0-9_.-]{1,128}$/;
const ACTIVE = 'ACTIVE';

const PRECISION_OPTIONS = [
  { value: 'MILLISECOND', label: 'Millisecond' },
  { value: 'MICROSECOND', label: 'Microsecond' },
];

export function validateKinesisStreamArn(arn: string): string | undefined {
  const trimmed = arn.trim();
  if (!trimmed) {
    return 'Enter the ARN of a Kinesis data stream.';
  }
  return KINESIS_STREAM_ARN.test(trimmed)
    ? undefined
    : 'Enter a Kinesis data stream ARN, for example arn:aws:kinesis:us-east-1:111122223333:stream/my-stream.';
}

function DestinationStatus({ destination }: { destination: KinesisDestination }) {
  switch (destination.status) {
    case ACTIVE:
      return <StatusIndicator type="success">Active</StatusIndicator>;
    case 'ENABLING':
      return <StatusIndicator type="in-progress">Enabling</StatusIndicator>;
    case 'UPDATING':
      return <StatusIndicator type="in-progress">Updating</StatusIndicator>;
    case 'DISABLING':
      return <StatusIndicator type="in-progress">Disabling</StatusIndicator>;
    case 'DISABLED':
      return <StatusIndicator type="stopped">Disabled</StatusIndicator>;
    case 'ENABLE_FAILED':
      return <StatusIndicator type="error">Enable failed</StatusIndicator>;
    default:
      return <StatusIndicator type="info">{destination.status}</StatusIndicator>;
  }
}

function formatPrecision(precision: CreationTimePrecision | null): string {
  return PRECISION_OPTIONS.find((option) => option.value === precision)?.label ?? 'Millisecond';
}

interface DestinationModalProps {
  table: TableDetail;
  /** The destination to edit; none to turn on a new one. */
  destination: KinesisDestination | null;
  onDismiss: () => void;
}

function DestinationModal({ table, destination, onDismiss }: DestinationModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const change = useChangeKinesisDestination(table.name);
  const [streamArn, setStreamArn] = useState(destination?.streamArn ?? '');
  const [precision, setPrecision] = useState<CreationTimePrecision>(
    destination?.precision ?? 'MILLISECOND',
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const arnError = hasSubmitted && !destination ? validateKinesisStreamArn(streamArn) : undefined;

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (!destination && validateKinesisStreamArn(streamArn)) {
      return;
    }
    change.mutate(
      { action: destination ? 'update' : 'enable', streamArn: streamArn.trim(), precision },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: destination
              ? 'The Kinesis data stream destination was updated.'
              : `Turning on streaming to Kinesis for ${table.name}.`,
          });
          onDismiss();
        },
        onError: (error) =>
          reportError(
            error,
            destination
              ? 'Failed to update the Kinesis data stream destination'
              : 'Failed to turn on streaming to Kinesis',
          ),
      },
    );
  }

  return (
    <Modal
      visible
      header={destination ? 'Edit Kinesis data stream destination' : 'Turn on streaming to Kinesis'}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={change.isPending} onClick={() => submit()}>
              {destination ? 'Save changes' : 'Turn on stream'}
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit} noValidate>
        <SpaceBetween size="l">
          <FormField
            label="Destination Kinesis data stream"
            description="Playground can't create Kinesis data streams. Enter the ARN of an existing stream."
            errorText={arnError}
          >
            <Input
              value={streamArn}
              disabled={destination !== null}
              placeholder="arn:aws:kinesis:<region>:<account>:stream/<name>"
              ariaLabel="Kinesis data stream ARN"
              onChange={({ detail }) => setStreamArn(detail.value)}
            />
          </FormField>
          <FormField
            label="Approximate creation date time precision"
            description="The precision of the ApproximateCreationDateTime value of each record."
          >
            <RadioGroup
              ariaLabel="Approximate creation date time precision"
              value={precision}
              items={PRECISION_OPTIONS}
              onChange={({ detail }) => setPrecision(detail.value as CreationTimePrecision)}
            />
          </FormField>
        </SpaceBetween>
      </form>
    </Modal>
  );
}

function TurnOffModal({
  table,
  destination,
  onDismiss,
}: {
  table: TableDetail;
  destination: KinesisDestination;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const change = useChangeKinesisDestination(table.name);

  function confirm(): void {
    change.mutate(
      { action: 'disable', streamArn: destination.streamArn, precision: 'MILLISECOND' },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Turning off streaming to Kinesis for ${table.name}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to turn off streaming to Kinesis'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Turn off streaming to Kinesis?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={change.isPending} onClick={confirm}>
              Turn off
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Item changes in {table.name} are no longer sent to {destination.streamArn}.
    </Modal>
  );
}

type OpenModal = 'none' | 'turn-on' | 'edit';

/** Built without a capture: streams the table's item changes to Kinesis data streams. */
export function KinesisContainer({ table }: { table: TableDetail }) {
  const destinations = useKinesisDestinations(table.name);
  const [selectedArn, setSelectedArn] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState<OpenModal>('none');
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [turningOff, setTurningOff] = useState<KinesisDestination | null>(null);
  const items = destinations.data ?? [];
  const selected = items.filter((destination) => destination.streamArn === selectedArn);
  const isSelectedActive = selected[0]?.status === ACTIVE;

  return (
    <>
      <Table
        variant="container"
        // Stream ARNs and DynamoDB's failure reasons are long; wrapping keeps every column visible
        wrapLines
        items={items}
        trackBy="streamArn"
        loading={destinations.isPending}
        loadingText="Loading destinations"
        selectionType="single"
        selectedItems={selected}
        onSelectionChange={({ detail }) =>
          setSelectedArn(detail.selectedItems[0]?.streamArn ?? null)
        }
        ariaLabels={{
          tableLabel: 'Kinesis data stream destinations',
          selectionGroupLabel: 'Kinesis data stream destinations',
          itemSelectionLabel: (_, destination) => destination.streamArn,
        }}
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Amazon Kinesis data stream details" />}
            description="Send the table's item changes to a Kinesis data stream."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  disabled={!isSelectedActive}
                  onClick={() => setTurningOff(selected[0] ?? null)}
                >
                  Turn off
                </Button>
                <Button disabled={!isSelectedActive} onClick={() => setOpenModal('edit')}>
                  Edit
                </Button>
                <Button onClick={() => setOpenModal('turn-on')}>Turn on</Button>
              </SpaceBetween>
            }
          >
            Amazon Kinesis data stream details
          </Header>
        }
        columnDefinitions={[
          {
            id: 'stream',
            header: 'Destination Kinesis data stream',
            cell: (destination) => destination.streamArn,
            isRowHeader: true,
          },
          {
            id: 'status',
            header: 'Status',
            cell: (destination) => (
              <SpaceBetween size="xxxs">
                <DestinationStatus destination={destination} />
                {destination.status === 'ENABLE_FAILED' && destination.statusDescription && (
                  <Box variant="small" color="text-status-error">
                    {destination.statusDescription}
                  </Box>
                )}
              </SpaceBetween>
            ),
          },
          {
            id: 'precision',
            header: 'Approximate creation date time precision',
            cell: (destination) => formatPrecision(destination.precision),
          },
        ]}
        empty={
          destinations.error ? (
            <ResourceErrorAlert
              error={destinations.error}
              resourceLabel="Kinesis destinations"
              onRetry={() => void destinations.refetch()}
            />
          ) : (
            <Box textAlign="center" color="inherit">
              <b>Streaming to Kinesis is off</b>
              <Box variant="p" color="inherit">
                Item changes aren&apos;t sent to any Kinesis data stream.
              </Box>
            </Box>
          )
        }
      />
      {openModal === 'turn-on' && (
        <DestinationModal table={table} destination={null} onDismiss={() => setOpenModal('none')} />
      )}
      {openModal === 'edit' && selected[0] && (
        <DestinationModal
          table={table}
          destination={selected[0]}
          onDismiss={() => setOpenModal('none')}
        />
      )}
      {turningOff && (
        <TurnOffModal
          table={table}
          destination={turningOff}
          onDismiss={() => setTurningOff(null)}
        />
      )}
    </>
  );
}
