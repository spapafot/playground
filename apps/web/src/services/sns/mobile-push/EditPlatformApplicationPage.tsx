import Autosuggest from '@cloudscape-design/components/autosuggest';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { snsPaths } from '../sns-paths';
import { useTopics } from '../sns-queries';
import { ApplicationNotFound } from './ApplicationNotFound';
import { CredentialFields } from './CredentialFields';
import {
  buildCredentials,
  emptyCredentials,
  pushServiceOf,
  validateCredentials,
} from './credentials-model';
import { EVENT_TOPIC_FIELDS } from './event-topic-fields';
import { usePlatformApplication, useUpdatePlatformApplication } from './mobile-push-queries';
import type {
  EventTopics,
  PlatformApplication,
  UpdatePlatformApplicationInput,
} from './mobile-push-types';

const TOPIC_ARN_PREFIX = 'arn:aws:sns:';

function topicError(topicArn: string | null): string | null {
  return topicArn && !topicArn.startsWith(TOPIC_ARN_PREFIX) ? 'Enter a topic ARN.' : null;
}

interface EventTopicFieldsProps {
  eventTopics: EventTopics;
  showsErrors: boolean;
  onChange: (eventTopics: EventTopics) => void;
}

function EventTopicFields({ eventTopics, showsErrors, onChange }: EventTopicFieldsProps) {
  const { data: topics, isPending } = useTopics();

  return (
    <SpaceBetween size="l">
      {EVENT_TOPIC_FIELDS.map(({ key, label }) => (
        <FormField
          key={key}
          label={label}
          errorText={showsErrors ? topicError(eventTopics[key]) : null}
        >
          <Autosuggest
            value={eventTopics[key] ?? ''}
            options={(topics ?? []).map(({ arn }) => ({ value: arn }))}
            statusType={isPending ? 'loading' : 'finished'}
            loadingText="Loading topics"
            empty="No topics"
            enteredTextLabel={(text) => `Use: "${text}"`}
            placeholder="Choose a topic or enter its ARN"
            ariaLabel={label}
            onChange={({ detail }) =>
              onChange({ ...eventTopics, [key]: detail.value.trim() || null })
            }
          />
        </FormField>
      ))}
    </SpaceBetween>
  );
}

function EditApplicationForm({ application }: { application: PlatformApplication }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateApplication = useUpdatePlatformApplication(application.arn);
  const service = pushServiceOf(application.platform);
  // A later refetch must not make a change from elsewhere look like the user's own
  const [openedTopics] = useState(application.eventTopics);
  const [eventTopics, setEventTopics] = useState(openedTopics);
  const [replacesCredentials, setReplacesCredentials] = useState(false);
  const [credentials, setCredentials] = useState(emptyCredentials(service ?? 'GCM'));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const credentialErrors =
    service && replacesCredentials ? validateCredentials(service, credentials) : {};

  function close(): void {
    navigate(snsPaths.platformApplication(application.arn));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    const hasTopicError = Object.values(eventTopics).some((arn) => topicError(arn) !== null);
    if (hasTopicError || Object.keys(credentialErrors).length > 0) return;
    const changedTopics = changedFields(openedTopics, eventTopics);
    const input: UpdatePlatformApplicationInput = {
      ...(Object.keys(changedTopics).length > 0 ? { eventTopics: changedTopics } : {}),
      ...(service && replacesCredentials
        ? { credentials: buildCredentials(service, credentials) }
        : {}),
    };
    if (Object.keys(input).length === 0) {
      close();
      return;
    }
    updateApplication.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Platform application ${application.name} updated successfully.`,
        });
        close();
      },
      onError: (error) => reportError(error, 'Failed to save platform application'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit platform application</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateApplication.isPending}
            onCancel={close}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description="Amazon SNS publishes an event to these topics when the endpoints of the application change. Leave a field empty to publish no event."
              >
                Event notifications
              </Header>
            }
          >
            <EventTopicFields
              eventTopics={eventTopics}
              showsErrors={hasSubmitted}
              onChange={setEventTopics}
            />
          </Container>
          {service && (
            <Container header={<Header variant="h2">Credentials</Header>}>
              <SpaceBetween size="l">
                <Checkbox
                  checked={replacesCredentials}
                  description="Amazon SNS does not show the saved credentials."
                  onChange={({ detail }) => setReplacesCredentials(detail.checked)}
                >
                  Replace the credentials
                </Checkbox>
                {replacesCredentials && (
                  <CredentialFields
                    service={service}
                    values={credentials}
                    errors={hasSubmitted ? credentialErrors : {}}
                    onChange={setCredentials}
                  />
                )}
              </SpaceBetween>
            </Container>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditPlatformApplicationPage() {
  const { arn: applicationArn = '' } = useParams();
  const query = usePlatformApplication(applicationArn);
  const { error, refetch } = query;
  const application = freshData(query);

  if (isNotFound(error)) return <ApplicationNotFound applicationArn={applicationArn} />;
  if (error && !application) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="platform application"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!application) return <LoadingState text="Loading platform application" />;
  return <EditApplicationForm key={application.arn} application={application} />;
}
