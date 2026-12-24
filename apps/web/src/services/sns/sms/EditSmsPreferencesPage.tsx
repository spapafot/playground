import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { LoggingRoleField } from '../delivery-logging/LoggingRoleField';
import { snsPaths } from '../sns-paths';
import {
  type SmsPreferences,
  type SmsType,
  useSmsPreferences,
  useUpdateSmsPreferences,
} from './sms-api';
import {
  buildSmsPreferences,
  SENDER_ID_CONSTRAINT,
  type SmsFormValues,
  validateSmsForm,
  valuesFromPreferences,
} from './sms-form';

function EditSmsPreferencesForm({ preferences }: { preferences: SmsPreferences }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updatePreferences = useUpdateSmsPreferences();
  // A later refetch must not make a change from elsewhere look like the user's own
  const [openedValues] = useState(() => valuesFromPreferences(preferences));
  const [values, setValues] = useState(openedValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateSmsForm(values) : {};

  function change(changes: Partial<SmsFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function close(): void {
    navigate(snsPaths.textMessaging);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (Object.keys(validateSmsForm(values)).length > 0) return;
    const changes = changedFields(buildSmsPreferences(openedValues), buildSmsPreferences(values));
    if (Object.keys(changes).length === 0) {
      close();
      return;
    }
    updatePreferences.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Text messaging preferences updated successfully.' });
        close();
      },
      onError: (error) => reportError(error, 'Failed to save text messaging preferences'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit text messaging preferences</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updatePreferences.isPending}
            onCancel={close}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Details</Header>}>
            <SpaceBetween size="l">
              <FormField label="Default message type">
                <RadioGroup
                  value={values.defaultMessageType}
                  items={[
                    {
                      value: 'Promotional',
                      label: 'Promotional',
                      description: 'Noncritical messages, such as marketing. Optimized for cost.',
                    },
                    {
                      value: 'Transactional',
                      label: 'Transactional',
                      description:
                        'Critical messages, such as one-time passwords. Optimized for delivery.',
                    },
                  ]}
                  onChange={({ detail }) => change({ defaultMessageType: detail.value as SmsType })}
                />
              </FormField>
              <FormField
                label="Default sender ID - optional"
                description="The name that appears as the sender on the device."
                constraintText={SENDER_ID_CONSTRAINT}
                errorText={errors.defaultSenderId}
              >
                <Input
                  value={values.defaultSenderId}
                  onChange={({ detail }) => change({ defaultSenderId: detail.value })}
                />
              </FormField>
              <FormField
                label="Account spend limit"
                description="The most to spend on text messages each month, in US dollars."
                errorText={errors.monthlySpendLimit}
              >
                <Input
                  value={values.monthlySpendLimit}
                  inputMode="numeric"
                  onChange={({ detail }) => change({ monthlySpendLimit: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Delivery status logging - optional</Header>}>
            <SpaceBetween size="l">
              <LoggingRoleField
                label="IAM role for delivery status logging"
                description="A role that lets Amazon SNS write to CloudWatch Logs."
                value={values.deliveryStatusRoleArn}
                errorText={errors.deliveryStatusRoleArn}
                onChange={(deliveryStatusRoleArn) => change({ deliveryStatusRoleArn })}
              />
              <FormField
                label="Success sample rate"
                description="The percentage of successful message deliveries to log."
                errorText={errors.successSampleRate}
              >
                <Input
                  value={values.successSampleRate}
                  inputMode="numeric"
                  onChange={({ detail }) => change({ successSampleRate: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Amazon S3 usage reports - optional</Header>}>
            <FormField
              label="Bucket name"
              description="The bucket that receives the daily SMS usage reports."
            >
              <Input
                value={values.usageReportBucket}
                onChange={({ detail }) => change({ usageReportBucket: detail.value })}
              />
            </FormField>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditSmsPreferencesPage() {
  const query = useSmsPreferences();
  const { error, refetch } = query;
  const preferences = freshData(query);

  if (error && !preferences) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="text messaging preferences"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!preferences) return <LoadingState text="Loading text messaging preferences" />;
  return <EditSmsPreferencesForm preferences={preferences} />;
}
