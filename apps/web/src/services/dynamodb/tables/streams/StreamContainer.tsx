import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../../config';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { StatusLabel } from '../../components/LastUpdated';
import { getOnOffDisplay } from '../../dynamodb-format';
import { isTableBusy, useUpdateTable } from '../../dynamodb-queries';
import type { StreamViewType, TableDetail } from '../../dynamodb-types';

export const STREAM_VIEW_TYPES: { value: StreamViewType; label: string; description: string }[] = [
  {
    value: 'KEYS_ONLY',
    label: 'Key attributes only',
    description: 'Only the key attributes of the changed item.',
  },
  { value: 'NEW_IMAGE', label: 'New image', description: 'The entire item after it was changed.' },
  { value: 'OLD_IMAGE', label: 'Old image', description: 'The entire item before it was changed.' },
  {
    value: 'NEW_AND_OLD_IMAGES',
    label: 'New and old images',
    description: 'The item both before and after it was changed.',
  },
];

export function formatStreamViewType(viewType: StreamViewType | null): string {
  return STREAM_VIEW_TYPES.find((option) => option.value === viewType)?.label ?? EMPTY_VALUE;
}

interface StreamModalProps {
  table: TableDetail;
  onDismiss: () => void;
}

function TurnOnStreamModal({ table, onDismiss }: StreamModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);
  const [viewType, setViewType] = useState<StreamViewType>('NEW_AND_OLD_IMAGES');

  function confirm(): void {
    updateTable.mutate(
      { stream: { enabled: true, viewType } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The DynamoDB stream of ${table.name} is on.` });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to turn on the DynamoDB stream'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Turn on DynamoDB stream"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateTable.isPending} onClick={confirm}>
              Turn on stream
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <FormField
        label="View type"
        description="What each stream record holds about the changed item."
      >
        <RadioGroup
          ariaLabel="View type"
          value={viewType}
          items={STREAM_VIEW_TYPES}
          onChange={({ detail }) => setViewType(detail.value as StreamViewType)}
        />
      </FormField>
    </Modal>
  );
}

function TurnOffStreamModal({ table, onDismiss }: StreamModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTable = useUpdateTable(table.name);

  function confirm(): void {
    updateTable.mutate(
      { stream: { enabled: false } },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The DynamoDB stream of ${table.name} is off.` });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to turn off the DynamoDB stream'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Turn off DynamoDB stream?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateTable.isPending} onClick={confirm}>
              Turn off
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Lambda triggers stop receiving changes from {table.name}. Turning the stream on again creates
      a new stream with a new ARN.
    </Modal>
  );
}

type OpenModal = 'none' | 'turn-on' | 'turn-off';

/** Built without a capture: the table's DynamoDB stream, turned on with a view type. */
export function StreamContainer({ table }: { table: TableDetail }) {
  const [openModal, setOpenModal] = useState<OpenModal>('none');
  const { enabled, viewType, arn } = table.stream;

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="DynamoDB stream details" />}
          description="Capture item-level changes in your table, and push the changes to a DynamoDB stream. You then can access the change information through the DynamoDB Streams API."
          actions={
            <Button
              disabled={isTableBusy(table)}
              onClick={() => setOpenModal(enabled ? 'turn-off' : 'turn-on')}
            >
              {enabled ? 'Turn off' : 'Turn on'}
            </Button>
          }
        >
          DynamoDB stream details
        </Header>
      }
    >
      <KeyValuePairs
        columns={3}
        items={[
          { label: 'Stream status', value: <StatusLabel display={getOnOffDisplay(enabled)} /> },
          { label: 'View type', value: enabled ? formatStreamViewType(viewType) : EMPTY_VALUE },
          {
            label: 'Latest stream ARN',
            value:
              enabled && arn ? (
                <CopyableValue label="Latest stream ARN" value={arn} />
              ) : (
                EMPTY_VALUE
              ),
          },
        ]}
      />
      {openModal === 'turn-on' && (
        <TurnOnStreamModal table={table} onDismiss={() => setOpenModal('none')} />
      )}
      {openModal === 'turn-off' && (
        <TurnOffStreamModal table={table} onDismiss={() => setOpenModal('none')} />
      )}
    </Container>
  );
}
