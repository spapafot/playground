import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { EMPTY_VALUE } from '../../../config';
import { snsPaths } from '../sns-paths';
import type { DeliveryLogging, TopicDetail } from '../sns-types';
import { LOGGING_PROTOCOL_LABELS } from './delivery-logging-model';

const COLUMN_DEFINITIONS: TableProps.ColumnDefinition<DeliveryLogging>[] = [
  {
    id: 'protocol',
    header: 'Protocol',
    cell: ({ protocol }) => LOGGING_PROTOCOL_LABELS[protocol],
    isRowHeader: true,
  },
  {
    id: 'sampleRate',
    header: 'Success sample rate',
    cell: ({ successRoleArn, successSampleRate }) =>
      successRoleArn ? `${successSampleRate ?? 0}%` : EMPTY_VALUE,
  },
  {
    id: 'successRole',
    header: 'IAM role for successful deliveries',
    cell: ({ successRoleArn }) => successRoleArn ?? EMPTY_VALUE,
  },
  {
    id: 'failureRole',
    header: 'IAM role for failed deliveries',
    cell: ({ failureRoleArn }) => failureRoleArn ?? EMPTY_VALUE,
  },
];

export function DeliveryLoggingTab({ topic }: { topic: TopicDetail }) {
  const navigate = useNavigate();

  return (
    <Table
      items={topic.deliveryLogging}
      columnDefinitions={COLUMN_DEFINITIONS}
      trackBy="protocol"
      wrapLines
      ariaLabels={{ tableLabel: 'Delivery status logging' }}
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Delivery status logging" />}
          description="These settings configure the logging of message delivery status to CloudWatch Logs."
          actions={<Button onClick={() => navigate(snsPaths.editTopic(topic.arn))}>Edit</Button>}
        >
          Delivery status logging
        </Header>
      }
      empty={
        <EmptyState
          title="No delivery status logging"
          description="The delivery status of this topic's messages is not logged."
        />
      }
    />
  );
}
