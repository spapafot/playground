import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import type { QueueDetail } from '../../../api/types';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { snsPaths } from '../../sns/sns-paths';
import type { QueueSubscription } from '../queue-integrations-api';
import { useQueueSubscriptions } from '../queue-integrations-queries';
import { sqsPaths } from '../sqs-paths';

const SUBSCRIBE_LABEL = 'Subscribe to Amazon SNS topic';

const COLUMNS: TableProps.ColumnDefinition<QueueSubscription>[] = [
  {
    id: 'subscriptionArn',
    header: 'Subscription ARN',
    isRowHeader: true,
    cell: (item) =>
      item.arn ? (
        <RouterLink href={snsPaths.subscription(item.arn)}>{item.arn}</RouterLink>
      ) : (
        EMPTY_VALUE
      ),
  },
  {
    id: 'topicArn',
    header: 'Topic ARN',
    cell: (item) => <RouterLink href={snsPaths.topic(item.topicArn)}>{item.topicArn}</RouterLink>,
  },
  { id: 'status', header: 'Status', cell: (item) => item.status || EMPTY_VALUE },
];

/** The SNS topics this queue is subscribed to. Built without a capture. */
export function QueueSnsSubscriptionsTab({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { data, error, isPending, isFetching, refetch } = useQueueSubscriptions(
    queue.name,
    queue.arn,
  );
  const subscriptions = data ?? [];
  const subscribe = () => navigate(sqsPaths.subscribeToTopic(queue.name));

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="SNS subscriptions"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={subscriptions}
        columnDefinitions={COLUMNS}
        trackBy={(item) => item.arn ?? item.topicArn}
        loading={isPending}
        loadingText="Loading SNS subscriptions"
        wrapLines
        ariaLabels={{ tableLabel: 'SNS subscriptions' }}
        header={
          <Header
            variant="h2"
            counter={isPending ? undefined : `(${subscriptions.length})`}
            info={<InfoLink topic="SNS subscriptions" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh SNS subscriptions"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button onClick={subscribe}>{SUBSCRIBE_LABEL}</Button>
              </SpaceBetween>
            }
          >
            SNS subscriptions
          </Header>
        }
        empty={
          <EmptyState
            title="No SNS subscriptions"
            description="This queue is not subscribed to any Amazon SNS topic."
            action={<Button onClick={subscribe}>{SUBSCRIBE_LABEL}</Button>}
          />
        }
      />
    </SpaceBetween>
  );
}
