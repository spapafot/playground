import Button from '@cloudscape-design/components/button';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator, {
  type StatusIndicatorProps,
} from '@cloudscape-design/components/status-indicator';
import Table, { type TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import type { QueueDetail } from '../../../api/types';
import { EmptyState } from '../../../components/EmptyState';
import { InfoLink } from '../../../components/InfoLink';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatIsoMinute } from '../../../utils/format';
import { functionNameFromArn } from '../../lambda/lambda-format';
import { lambdaPaths } from '../../lambda/lambda-paths';
import type { EventSourceMapping } from '../../lambda/lambda-types';
import { useQueueLambdaTriggers } from '../queue-integrations-queries';
import { sqsPaths } from '../sqs-paths';

const CONFIGURE_LABEL = 'Configure Lambda function trigger';

const STATE_TYPES: Record<string, StatusIndicatorProps.Type> = {
  Enabled: 'success',
  Disabled: 'stopped',
  Creating: 'pending',
  Enabling: 'pending',
  Updating: 'pending',
  Disabling: 'pending',
  Deleting: 'pending',
};

function TriggerState({ state }: { state: string | null }) {
  if (!state) return <>{EMPTY_VALUE}</>;
  return <StatusIndicator type={STATE_TYPES[state] ?? 'info'}>{state}</StatusIndicator>;
}

function FunctionCell({ mapping }: { mapping: EventSourceMapping }) {
  if (!mapping.functionArn) return <>{EMPTY_VALUE}</>;
  const functionName = functionNameFromArn(mapping.functionArn);
  return (
    <RouterLink href={lambdaPaths.function(functionName, 'configure', 'triggers')}>
      {mapping.functionArn}
    </RouterLink>
  );
}

const COLUMNS: TableProps.ColumnDefinition<EventSourceMapping>[] = [
  { id: 'uuid', header: 'UUID', cell: (item) => item.uuid, isRowHeader: true },
  {
    id: 'function',
    header: 'Lambda function ARN',
    cell: (item) => <FunctionCell mapping={item} />,
  },
  { id: 'state', header: 'Status', cell: (item) => <TriggerState state={item.state} /> },
  { id: 'batchSize', header: 'Batch size', cell: (item) => item.batchSize ?? EMPTY_VALUE },
  {
    id: 'lastModified',
    header: 'Last modified',
    cell: (item) => formatIsoMinute(item.lastModified),
  },
];

/** The Lambda functions that poll this queue. Built without a capture. */
export function QueueLambdaTriggersTab({ queue }: { queue: QueueDetail }) {
  const navigate = useNavigate();
  const { data, error, isPending, isFetching, refetch } = useQueueLambdaTriggers(
    queue.name,
    queue.arn,
  );
  const triggers = data ?? [];
  const configure = () => navigate(sqsPaths.configureLambdaTrigger(queue.name));

  return (
    <SpaceBetween size="l">
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="Lambda triggers"
          onRetry={() => void refetch()}
        />
      )}
      <Table
        items={triggers}
        columnDefinitions={COLUMNS}
        trackBy="uuid"
        loading={isPending}
        loadingText="Loading Lambda triggers"
        wrapLines
        ariaLabels={{ tableLabel: 'Lambda triggers' }}
        header={
          <Header
            variant="h2"
            counter={isPending ? undefined : `(${triggers.length})`}
            info={<InfoLink topic="Lambda triggers" />}
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                <Button
                  iconName="refresh"
                  ariaLabel="Refresh Lambda triggers"
                  loading={isFetching && !isPending}
                  onClick={() => void refetch()}
                />
                <Button onClick={configure}>{CONFIGURE_LABEL}</Button>
              </SpaceBetween>
            }
          >
            Lambda triggers
          </Header>
        }
        empty={
          <EmptyState
            title="No Lambda triggers"
            description="No Lambda function is configured to process messages from this queue."
            action={<Button onClick={configure}>{CONFIGURE_LABEL}</Button>}
          />
        }
      />
    </SpaceBetween>
  );
}
