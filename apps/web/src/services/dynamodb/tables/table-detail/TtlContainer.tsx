import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';

import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { LastUpdated, StatusLabel } from '../../components/LastUpdated';
import { getTtlStatusDisplay } from '../../dynamodb-format';
import { useUpdateTtl } from '../../dynamodb-queries';
import type { TableDetail } from '../../dynamodb-types';
import type { TableRefresh } from './table-refresh';
import { TtlPreviewModal } from './TtlPreviewModal';

const MAX_ATTRIBUTE_NAME_LENGTH = 255;

interface TtlModalProps {
  table: TableDetail;
  onDismiss: () => void;
}

function validateAttributeName(attributeName: string): string | undefined {
  const trimmed = attributeName.trim();
  if (!trimmed) {
    return 'Enter a TTL attribute name.';
  }
  return trimmed.length > MAX_ATTRIBUTE_NAME_LENGTH
    ? 'The attribute name can have up to 255 characters.'
    : undefined;
}

function TurnOnTtlModal({ table, onDismiss }: TtlModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTtl = useUpdateTtl(table.name);
  const [attributeName, setAttributeName] = useState('');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errorText = hasSubmitted ? validateAttributeName(attributeName) : undefined;

  function submit(event?: FormEvent): void {
    event?.preventDefault();
    setHasSubmitted(true);
    if (validateAttributeName(attributeName) !== undefined) {
      return;
    }
    updateTtl.mutate(
      { enabled: true, attributeName: attributeName.trim() },
      {
        onSuccess: () => {
          notify({
            type: 'success',
            content: `Time to Live (TTL) is turning on for ${table.name}.`,
          });
          onDismiss();
        },
        onError: (error) => reportError(error, 'Failed to turn on Time to Live (TTL)'),
      },
    );
  }

  return (
    <Modal
      visible
      header="Turn on Time to Live (TTL)"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateTtl.isPending} onClick={() => submit()}>
              Turn on TTL
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <form onSubmit={submit} noValidate>
        <FormField
          label="TTL attribute name"
          description="The name of the attribute that will be stored in the TTL timestamp."
          errorText={errorText}
        >
          <Input
            value={attributeName}
            placeholder="Enter attribute name"
            ariaRequired
            onChange={({ detail }) => setAttributeName(detail.value)}
          />
        </FormField>
      </form>
    </Modal>
  );
}

function TurnOffTtlModal({ table, onDismiss }: TtlModalProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateTtl = useUpdateTtl(table.name);

  function confirm(): void {
    updateTtl.mutate(
      { enabled: false, attributeName: table.ttl.attributeName ?? '' },
      {
        onSuccess: () =>
          notify({
            type: 'success',
            content: `Time to Live (TTL) is turning off for ${table.name}.`,
          }),
        onError: (error) => reportError(error, 'Failed to turn off Time to Live (TTL)'),
        onSettled: onDismiss,
      },
    );
  }

  return (
    <Modal
      visible
      header="Turn off TTL?"
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={updateTtl.isPending} onClick={confirm}>
              Turn off
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Expired items in {table.name} will no longer be deleted automatically.
    </Modal>
  );
}

interface TtlContainerProps {
  table: TableDetail;
  refresh: TableRefresh;
}

type OpenModal = 'none' | 'turn-on' | 'turn-off' | 'preview';

export function TtlContainer({ table, refresh }: TtlContainerProps) {
  const [openModal, setOpenModal] = useState<OpenModal>('none');
  const { status, attributeName } = table.ttl;
  const isOn = status === 'ENABLED' || status === 'ENABLING';
  const isChanging = status === 'ENABLING' || status === 'DISABLING';

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Time to Live (TTL)" />}
          description="Automatically delete expired items from a table."
          actions={
            <SpaceBetween direction="horizontal" size="xs" alignItems="center">
              <LastUpdated {...refresh} refreshAriaLabel="Refresh table TTL" />
              <Button onClick={() => setOpenModal('preview')}>Run preview</Button>
              <Button
                disabled={isChanging}
                onClick={() => setOpenModal(isOn ? 'turn-off' : 'turn-on')}
              >
                {isOn ? 'Turn off' : 'Turn on'}
              </Button>
            </SpaceBetween>
          }
        >
          Time to Live (TTL)
        </Header>
      }
    >
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'TTL status', value: <StatusLabel display={getTtlStatusDisplay(status)} /> },
          ...(isOn && attributeName ? [{ label: 'TTL attribute', value: attributeName }] : []),
        ]}
      />
      {openModal === 'turn-on' && (
        <TurnOnTtlModal table={table} onDismiss={() => setOpenModal('none')} />
      )}
      {openModal === 'preview' && (
        <TtlPreviewModal table={table} onDismiss={() => setOpenModal('none')} />
      )}
      {openModal === 'turn-off' && (
        <TurnOffTtlModal table={table} onDismiss={() => setOpenModal('none')} />
      )}
    </Container>
  );
}
