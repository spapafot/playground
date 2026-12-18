import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { formatDateTime } from '../../../utils/format';
import { cloudwatchPaths } from '../../cloudwatch/cloudwatch-paths';
import { LOG_LEVEL_LABELS } from '../components/logging-draft';
import { ResourceLink } from '../components/ResourceLink';
import { eventbridgePaths } from '../eventbridge-paths';
import { useEventBus } from '../eventbridge-queries';
import type { EventBusDetail } from '../eventbridge-types';
import { DeleteEventBusModal } from './DeleteEventBusModal';
import { EventBusTabs } from './EventBusTabs';
import { useEventBusDeleteState } from './use-event-bus-delete-state';

const DETAIL_COLUMNS = 3;

function EventBusDetailsContainer({ eventBus }: { eventBus: EventBusDetail }) {
  const { logging } = eventBus;
  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={[
          { label: 'Name', value: <CopyableValue label="Name" value={eventBus.name} /> },
          { label: 'ARN', value: <CopyableValue label="ARN" value={eventBus.arn} /> },
          { label: 'Description', value: eventBus.description ?? EMPTY_VALUE },
          { label: 'AWS KMS key', value: eventBus.kmsKeyIdentifier ?? 'AWS owned key' },
          {
            label: 'Dead-letter queue (DLQ)',
            value: <ResourceLink arn={eventBus.deadLetterQueueArn} />,
          },
          { label: 'Log level', value: LOG_LEVEL_LABELS[logging?.level ?? 'OFF'] },
          {
            label: 'CloudWatch log group',
            value: logging?.logGroupName ? (
              <RouterLink href={cloudwatchPaths.logGroup(logging.logGroupName)}>
                {logging.logGroupName}
              </RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'Event detail in logs', value: logging?.includesDetail ? 'On' : 'Off' },
          { label: 'Created', value: formatDateTime(eventBus.createdAt) },
          { label: 'Last modified', value: formatDateTime(eventBus.modifiedAt) },
        ]}
      />
    </Container>
  );
}

export function EventBusDetailPage() {
  const { bus: eventBusName = '' } = useParams();
  const navigate = useNavigate();
  const { data: eventBus, error, isPending, refetch } = useEventBus(eventBusName);
  const deleteState = useEventBusDeleteState(eventBusName);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const isMissing = error !== null && isNotFound(error);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button
                disabled={deleteState.isDisabled || isMissing}
                disabledReason={deleteState.disabledReason}
                onClick={() => setIsDeleteOpen(true)}
              >
                Delete
              </Button>
              <Button
                disabled={isMissing}
                onClick={() => navigate(eventbridgePaths.editEventBus(eventBusName))}
              >
                Edit
              </Button>
              <Button
                disabled={isMissing}
                onClick={() => navigate(eventbridgePaths.sendEvents(eventBusName))}
              >
                Send events
              </Button>
            </SpaceBetween>
          }
        >
          {eventBusName}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {isMissing && (
          <NotFoundState
            title="Event bus not found"
            message={`Event bus ${eventBusName} doesn't exist.`}
            backHref={eventbridgePaths.eventBuses}
            backText="Event buses"
          />
        )}
        {error && !isMissing && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="event bus"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading event bus" />}
        {eventBus && <EventBusDetailsContainer eventBus={eventBus} />}
        {eventBus && <EventBusTabs eventBus={eventBus} />}
      </SpaceBetween>
      {isDeleteOpen && (
        <DeleteEventBusModal
          eventBusName={eventBusName}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(eventbridgePaths.eventBuses)}
        />
      )}
    </ContentLayout>
  );
}
