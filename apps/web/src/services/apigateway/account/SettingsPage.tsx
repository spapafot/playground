import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { apigatewayPaths } from '../apigateway-paths';
import { useApigatewayAccount } from '../apigateway-queries';
import type { AccountSettings } from '../apigateway-types';
import { ConfirmActionModal } from '../rest-stages/ConfirmActionModal';
import { useUpdateCloudWatchRole } from './account-queries';

const THROTTLING_COLUMNS = 2;

function LoggingContainer({ account }: { account: AccountSettings }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateCloudWatchRole();
  const [isRemoveOpen, setIsRemoveOpen] = useState(false);

  function removeRole(): void {
    update.mutate(
      { mode: 'none' },
      {
        onSuccess: () =>
          notify({ type: 'success', content: 'Successfully removed the CloudWatch log role.' }),
        onError: (error) => reportError(error, 'Failed to remove the CloudWatch log role'),
        onSettled: () => setIsRemoveOpen(false),
      },
    );
  }

  return (
    <>
      <Container
        header={
          <Header
            variant="h2"
            description="API Gateway assumes this role to write the execution and access logs of REST API stages."
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {account.cloudwatchRoleArn && (
                  <Button onClick={() => setIsRemoveOpen(true)}>Remove role</Button>
                )}
                <Button onClick={() => navigate(apigatewayPaths.editSettings)}>Edit</Button>
              </SpaceBetween>
            }
          >
            Logging
          </Header>
        }
      >
        <KeyValuePairs
          items={[
            {
              label: 'CloudWatch log role ARN',
              value: account.cloudwatchRoleArn ?? EMPTY_VALUE,
            },
          ]}
        />
      </Container>
      {isRemoveOpen && (
        <ConfirmActionModal
          title="Remove CloudWatch log role"
          confirmLabel="Remove role"
          loading={update.isPending}
          onConfirm={removeRole}
          onDismiss={() => setIsRemoveOpen(false)}
        >
          Stages can&apos;t turn on execution logs or data tracing until a role is set again. The
          role itself stays in IAM.
        </ConfirmActionModal>
      )}
    </>
  );
}

function ThrottlingContainer({ account }: { account: AccountSettings }) {
  const { rateLimit, burstLimit } = account.throttling;
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="The most requests API Gateway accepts for the account in this Region. Stages and usage plans can set lower limits."
        >
          Account throttling
        </Header>
      }
    >
      <KeyValuePairs
        columns={THROTTLING_COLUMNS}
        items={[
          {
            label: 'Rate',
            value: rateLimit === null ? EMPTY_VALUE : `${rateLimit} requests per second`,
          },
          { label: 'Burst', value: burstLimit === null ? EMPTY_VALUE : `${burstLimit} requests` },
        ]}
      />
    </Container>
  );
}

/** Built without a capture: the account settings shared by every API in the Region. */
export function SettingsPage() {
  const { data: account, error, isPending, refetch } = useApigatewayAccount();

  function renderContent() {
    if (error) {
      return (
        <ResourceErrorAlert error={error} resourceLabel="settings" onRetry={() => void refetch()} />
      );
    }
    if (isPending) return <LoadingState text="Loading settings" />;
    return (
      <SpaceBetween size="l">
        <LoggingContainer account={account} />
        <ThrottlingContainer account={account} />
      </SpaceBetween>
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Settings</Header>}>{renderContent()}</ContentLayout>
  );
}
