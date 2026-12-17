import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { CopyableValue } from '../../../components/CopyableValue';
import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { RouterLink } from '../../../components/RouterLink';
import { EMPTY_VALUE } from '../../../config';
import { topicNameFromArn } from '../sns-format';
import { snsPaths } from '../sns-paths';
import { ApplicationNotFound } from './ApplicationNotFound';
import { PUSH_SERVICE_LABELS } from './credentials-model';
import { EndpointsTable } from './EndpointsTable';
import { EVENT_TOPIC_FIELDS } from './event-topic-fields';
import { useDeletePlatformApplication, usePlatformApplication } from './mobile-push-queries';
import type { Platform, PlatformApplication } from './mobile-push-types';
import { platformApplicationName } from './platform-application-name';

const DETAIL_COLUMNS = 3;

function ApplicationDetails({ application }: { application: PlatformApplication }) {
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Name', value: application.name },
    { label: 'ARN', value: <CopyableValue label="ARN" value={application.arn} /> },
    {
      label: 'Push notification platform',
      value: PUSH_SERVICE_LABELS[application.platform as Platform] ?? application.platform,
    },
  ];
  if (application.appleTeamId) items.push({ label: 'Team ID', value: application.appleTeamId });
  if (application.appleBundleId) {
    items.push({ label: 'Bundle ID', value: application.appleBundleId });
  }

  return (
    <Container header={<Header variant="h2">Details</Header>}>
      <KeyValuePairs columns={DETAIL_COLUMNS} items={items} />
    </Container>
  );
}

function EventNotificationsTab({ application }: { application: PlatformApplication }) {
  const navigate = useNavigate();
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The topics Amazon SNS publishes an event to when the endpoints change."
          actions={
            <Button onClick={() => navigate(snsPaths.editPlatformApplication(application.arn))}>
              Edit
            </Button>
          }
        >
          Event notifications
        </Header>
      }
    >
      <KeyValuePairs
        columns={DETAIL_COLUMNS}
        items={EVENT_TOPIC_FIELDS.map(({ key, label }) => {
          const topicArn = application.eventTopics[key];
          return {
            label,
            value: topicArn ? (
              <RouterLink href={snsPaths.topic(topicArn)}>{topicNameFromArn(topicArn)}</RouterLink>
            ) : (
              EMPTY_VALUE
            ),
          };
        })}
      />
    </Container>
  );
}

/** Built without a capture. */
export function PlatformApplicationPage() {
  const { arn: applicationArn = '' } = useParams();
  const navigate = useNavigate();
  const { data: application, error, isPending, refetch } = usePlatformApplication(applicationArn);
  const deletion = useDeletePlatformApplication();
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const name = platformApplicationName(applicationArn);

  if (isNotFound(error)) return <ApplicationNotFound applicationArn={applicationArn} />;

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={() => navigate(snsPaths.editPlatformApplication(applicationArn))}>
                Edit
              </Button>
              <Button onClick={() => setIsDeleteOpen(true)}>Delete</Button>
            </SpaceBetween>
          }
        >
          {name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="platform application"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading platform application" />}
        {application && <ApplicationDetails application={application} />}
        {application && (
          <Tabs
            ariaLabel="Platform application"
            tabs={[
              {
                id: 'endpoints',
                label: 'Endpoints',
                content: <EndpointsTable applicationArn={application.arn} />,
              },
              {
                id: 'event-notifications',
                label: 'Event notifications',
                content: <EventNotificationsTab application={application} />,
              },
            ]}
          />
        )}
      </SpaceBetween>
      {isDeleteOpen && (
        <DeleteResourceModal
          resourceType="platform application"
          name={name}
          deletion={deletion}
          variables={applicationArn}
          onDismiss={() => setIsDeleteOpen(false)}
          onDeleted={() => navigate(snsPaths.platformApplications)}
        >
          Its endpoints are deleted with it.
        </DeleteResourceModal>
      )}
    </ContentLayout>
  );
}
