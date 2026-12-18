import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useNavigate } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { snsPaths } from '../sns-paths';
import { type SmsPreferences, useSmsPreferences } from './sms-api';

const COLUMNS = 3;

function PreferencesContainer({ preferences }: { preferences: SmsPreferences }) {
  const navigate = useNavigate();
  const { monthlySpendLimit, successSampleRate } = preferences;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The defaults for the text messages that this account sends."
          actions={<Button onClick={() => navigate(snsPaths.editSmsPreferences)}>Edit</Button>}
        >
          Text messaging preferences
        </Header>
      }
    >
      <KeyValuePairs
        columns={COLUMNS}
        items={[
          {
            label: 'Default message type',
            value: preferences.defaultMessageType ?? 'Promotional',
          },
          { label: 'Default sender ID', value: preferences.defaultSenderId ?? EMPTY_VALUE },
          {
            label: 'Account spend limit',
            value: monthlySpendLimit ? `$${monthlySpendLimit} per month` : EMPTY_VALUE,
          },
          {
            label: 'IAM role for delivery status logging',
            value: preferences.deliveryStatusRoleArn ?? EMPTY_VALUE,
          },
          {
            label: 'Success sample rate',
            value: successSampleRate ? `${successSampleRate}%` : EMPTY_VALUE,
          },
          {
            label: 'Amazon S3 bucket for usage reports',
            value: preferences.usageReportBucket ?? EMPTY_VALUE,
          },
        ]}
      />
    </Container>
  );
}

/** Built without a capture. */
export function TextMessagingPage() {
  const { data: preferences, error, isPending, refetch } = useSmsPreferences();

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="AWS Emulator stores these settings, but sends no text messages."
        >
          Mobile text messaging (SMS)
        </Header>
      }
    >
      <SpaceBetween size="l">
        {error && (
          <ResourceErrorAlert
            error={error}
            resourceLabel="text messaging preferences"
            onRetry={() => void refetch()}
          />
        )}
        {isPending && <LoadingState text="Loading text messaging preferences" />}
        {preferences && (
          <Container header={<Header variant="h2">Account information</Header>}>
            <KeyValuePairs
              columns={COLUMNS}
              items={[
                {
                  label: 'SMS sandbox',
                  value: preferences.isInSandbox
                    ? 'This account is in the SMS sandbox'
                    : 'This account is not in the SMS sandbox',
                },
              ]}
            />
          </Container>
        )}
        {preferences && <PreferencesContainer preferences={preferences} />}
      </SpaceBetween>
    </ContentLayout>
  );
}
