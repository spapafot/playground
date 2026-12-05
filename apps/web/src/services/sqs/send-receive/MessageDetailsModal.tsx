import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Modal from '@cloudscape-design/components/modal';
import Table from '@cloudscape-design/components/table';
import Tabs from '@cloudscape-design/components/tabs';

import type { ReceivedMessage } from '../../../api/types';
import { EmptyState } from '../../../components/EmptyState';
import { JsonBlock } from '../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../config';
import { countUtf8Bytes, formatByteCount, formatIsoMinute } from '../../../utils/format';

/** SQS reports first-receive time as epoch milliseconds in a string attribute. */
function epochMillisecondsToIso(value: string | undefined): string | null {
  const milliseconds = Number(value);
  return value && Number.isFinite(milliseconds) ? new Date(milliseconds).toISOString() : null;
}

function measureAttributesSize(message: ReceivedMessage): number {
  return Object.entries(message.messageAttributes).reduce(
    (total, [name, attribute]) =>
      total +
      countUtf8Bytes(name) +
      countUtf8Bytes(attribute.dataType) +
      countUtf8Bytes(attribute.stringValue ?? ''),
    0,
  );
}

function AttributesTab({ message }: { message: ReceivedMessage }) {
  const attributes = Object.entries(message.messageAttributes).map(([name, attribute]) => ({
    name,
    ...attribute,
  }));

  return (
    <Table
      variant="borderless"
      items={attributes}
      trackBy="name"
      ariaLabels={{ tableLabel: 'Message attributes' }}
      columnDefinitions={[
        { id: 'name', header: 'Name', cell: (attribute) => attribute.name, isRowHeader: true },
        { id: 'type', header: 'Type', cell: (attribute) => attribute.dataType },
        {
          id: 'value',
          header: 'Value',
          cell: (attribute) => attribute.stringValue ?? EMPTY_VALUE,
        },
      ]}
      empty={
        <EmptyState
          title="No message attributes"
          description="This message was sent without message attributes."
        />
      }
    />
  );
}

function DetailsTab({ message }: { message: ReceivedMessage }) {
  const attributeCount = Object.keys(message.messageAttributes).length;
  const firstReceived = epochMillisecondsToIso(message.attributes.ApproximateFirstReceiveTimestamp);

  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'ID', value: message.messageId },
        { label: 'Size', value: formatByteCount(countUtf8Bytes(message.body)) },
        { label: 'MD5 of message body', value: message.md5OfBody },
        { label: 'Sender account ID', value: message.attributes.SenderId ?? EMPTY_VALUE },
        { label: 'Sent', value: formatIsoMinute(message.sentTimestamp) },
        { label: 'First received', value: formatIsoMinute(firstReceived) },
        { label: 'Receive count', value: message.receiveCount },
        { label: 'Message attributes count', value: attributeCount },
        {
          label: 'Message attributes size',
          value: formatByteCount(measureAttributesSize(message)),
        },
      ]}
    />
  );
}

interface MessageDetailsModalProps {
  message: ReceivedMessage;
  onDismiss: () => void;
}

export function MessageDetailsModal({ message, onDismiss }: MessageDetailsModalProps) {
  return (
    <Modal
      visible
      size="large"
      header={`Message: ${message.messageId}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <Button variant="primary" onClick={onDismiss}>
            Done
          </Button>
        </Box>
      }
    >
      <Tabs
        ariaLabel="Message details"
        tabs={[
          {
            id: 'body',
            label: 'Body',
            content: <JsonBlock label="Message body" text={message.body} showCopyButton />,
          },
          { id: 'attributes', label: 'Attributes', content: <AttributesTab message={message} /> },
          { id: 'details', label: 'Details', content: <DetailsTab message={message} /> },
        ]}
      />
    </Modal>
  );
}
