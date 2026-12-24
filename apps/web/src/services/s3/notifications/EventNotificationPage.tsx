import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditConfigurationPage } from '../components/EditConfigurationPage';
import { SettingForm } from '../components/SettingForm';
import { propertiesApi } from '../properties/properties-api';
import { EVENT_NOTIFICATIONS_DESCRIPTION } from '../properties/property-descriptions';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import {
  type EventNotification,
  type EventNotificationInput,
  mapSection,
  type NotificationDestinationType,
} from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { DestinationArnField } from './DestinationArnField';
import { EventTypeFields } from './EventTypeFields';
import { DESTINATION_TYPES, listQueueOptions, listTopicOptions } from './notification-destinations';
import {
  getNotificationErrors,
  type NotificationDraft,
  toNotificationDraft,
  toNotificationInput,
} from './notification-draft';

const DESTINATION_DESCRIPTION =
  'Choose a destination to publish the event. Saving adds a statement to its policy that lets ' +
  'Amazon S3 deliver the events of this bucket.';

interface DestinationFieldProps {
  draft: NotificationDraft;
  onArnChange: (arn: string) => void;
  errorText?: string;
}

function DestinationField({ draft, onArnChange, errorText }: DestinationFieldProps) {
  const value = draft.arns[draft.destinationType];
  switch (draft.destinationType) {
    case 'lambda':
      return <LambdaFunctionField value={value} onChange={onArnChange} errorText={errorText} />;
    case 'sns':
      return (
        <DestinationArnField
          resourceName="SNS topic"
          serviceId="sns"
          listOptions={listTopicOptions}
          value={value}
          onChange={onArnChange}
          errorText={errorText}
        />
      );
    case 'sqs':
      return (
        <DestinationArnField
          resourceName="SQS queue"
          serviceId="sqs"
          listOptions={listQueueOptions}
          value={value}
          onChange={onArnChange}
          errorText={errorText}
        />
      );
  }
}

interface EventNotificationFormProps {
  notification: EventNotification | undefined;
  existingNames: string[];
  reload: () => Promise<EventNotification | null | undefined>;
}

function EventNotificationForm({
  notification,
  existingNames,
  reload,
}: EventNotificationFormProps) {
  const { bucketName } = useBucketLocation();
  const [draft, setDraft] = useState(() => toNotificationDraft(notification));
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    EventNotificationInput,
    EventNotification | null
  >({
    bucketName,
    openedWith: notification ?? null,
    openedInput: notification && toNotificationInput(toNotificationDraft(notification)),
    reload,
    save: (input, stored) =>
      notification
        ? propertiesApi.updateEventNotification(bucketName, notification.name, input, stored)
        : propertiesApi.createEventNotification(bucketName, input),
    successText: `Successfully ${notification ? 'edited' : 'created'} event notification "${draft.name.trim()}".`,
    returnPath,
  });
  const errors = getNotificationErrors(
    draft,
    existingNames.filter((name) => name !== notification?.name),
  );
  const shownErrors = showErrors ? errors : {};

  function submit(): void {
    setShowErrors(true);
    if (Object.keys(errors).length === 0) save(toNotificationInput(draft));
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert setting="The event notification" isDeleted={loaded === null} />
        )
      }
      onSave={submit}
    >
      <Container header={<Header variant="h2">General configuration</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Event name"
            constraintText="Event name can contain up to 255 characters."
            errorText={shownErrors.name}
          >
            <Input
              value={draft.name}
              onChange={({ detail }) => setDraft({ ...draft, name: detail.value })}
            />
          </FormField>
          <FormField
            label="Prefix - optional"
            description="Limit the notifications to objects with key starting with specified characters."
          >
            <Input
              value={draft.prefix}
              placeholder="images/"
              onChange={({ detail }) => setDraft({ ...draft, prefix: detail.value })}
            />
          </FormField>
          <FormField
            label="Suffix - optional"
            description="Limit the notifications to objects with key ending with specified characters."
          >
            <Input
              value={draft.suffix}
              placeholder=".jpg"
              onChange={({ detail }) => setDraft({ ...draft, suffix: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description={
              'Specify at least one event for which you want to receive notifications. For each ' +
              'group, you can choose an event type for all events, or you can choose one or more ' +
              'individual events.'
            }
          >
            Event types
          </Header>
        }
      >
        <EventTypeFields
          selected={draft.events}
          onChange={(events) => setDraft({ ...draft, events })}
          errorText={shownErrors.events}
        />
      </Container>
      <Container
        header={
          <Header variant="h2" description={DESTINATION_DESCRIPTION}>
            Destination
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Destination">
            <RadioGroup
              value={draft.destinationType}
              items={DESTINATION_TYPES}
              onChange={({ detail }) =>
                setDraft({
                  ...draft,
                  destinationType: detail.value as NotificationDestinationType,
                })
              }
            />
          </FormField>
          <DestinationField
            draft={draft}
            errorText={shownErrors.destination}
            onArnChange={(arn) =>
              setDraft({ ...draft, arns: { ...draft.arns, [draft.destinationType]: arn } })
            }
          />
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EventNotificationPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditConfigurationPage
      itemLabel="event notification"
      infoTopic="Event notifications"
      description={EVENT_NOTIFICATIONS_DESCRIPTION}
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={(properties) =>
        mapSection(properties.notifications, ({ eventNotifications }) => eventNotifications)
      }
      getName={(item) => item.name}
      tabId="properties"
    >
      {(item, existing, reload) => (
        <EventNotificationForm
          notification={item}
          existingNames={existing.map(({ name }) => name)}
          reload={reload}
        />
      )}
    </EditConfigurationPage>
  );
}
