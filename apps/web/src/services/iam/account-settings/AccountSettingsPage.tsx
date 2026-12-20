import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TextContent from '@cloudscape-design/components/text-content';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { iamPaths } from '../iam-paths';
import type { GlobalEndpointTokenVersion } from './account-settings-api';
import { usePasswordPolicy, useStsSettings } from './account-settings-queries';
import { EditStsSettingsModal } from './EditStsSettingsModal';
import { describePasswordPolicy, IAM_DEFAULT_RULES } from './password-policy-model';

export const TOKEN_VERSION_LABELS: Record<GlobalEndpointTokenVersion, string> = {
  v1Token: 'Valid only in AWS Regions enabled by default',
  v2Token: 'Valid in all AWS Regions',
};

function RuleList({ intro, rules }: { intro: string; rules: string[] }) {
  return (
    <TextContent>
      <p>{intro}</p>
      <ul>
        {rules.map((rule) => (
          <li key={rule}>{rule}</li>
        ))}
      </ul>
    </TextContent>
  );
}

function PasswordPolicyContainer() {
  const navigate = useNavigate();
  const { data: policy, error, isPending, refetch } = usePasswordPolicy();
  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <Button
              ariaLabel="Edit password policy"
              disabled={isPending || Boolean(error)}
              onClick={() => navigate(iamPaths.editPasswordPolicy)}
            >
              Edit
            </Button>
          }
        >
          Password policy
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="password policy"
          onRetry={() => void refetch()}
        />
      )}
      {isPending && <LoadingState text="Loading password policy" />}
      {policy === null && (
        <RuleList
          intro="This AWS account uses the following default password policy:"
          rules={IAM_DEFAULT_RULES}
        />
      )}
      {policy && (
        <RuleList
          intro="This AWS account uses the following custom password policy:"
          rules={describePasswordPolicy(policy)}
        />
      )}
    </Container>
  );
}

function StsContainer() {
  const { data: settings, error, isPending, refetch } = useStsSettings();
  const [isEditing, setIsEditing] = useState(false);
  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Session tokens from the global endpoint (https://sts.amazonaws.com) are valid only in AWS Regions that are enabled by default, unless you change their compatibility."
        >
          Security Token Service (STS)
        </Header>
      }
    >
      {error && (
        <ResourceErrorAlert
          error={error}
          resourceLabel="STS settings"
          onRetry={() => void refetch()}
        />
      )}
      {isPending && <LoadingState text="Loading STS settings" />}
      {settings && (
        <SpaceBetween size="s">
          <Header
            variant="h3"
            actions={
              <Button ariaLabel="Edit global endpoint" onClick={() => setIsEditing(true)}>
                Edit
              </Button>
            }
          >
            Session tokens from the STS endpoints
          </Header>
          <KeyValuePairs
            items={[
              {
                label: 'Global endpoint',
                value: TOKEN_VERSION_LABELS[settings.globalEndpointTokenVersion],
              },
            ]}
          />
        </SpaceBetween>
      )}
      {isEditing && settings && (
        <EditStsSettingsModal settings={settings} onDismiss={() => setIsEditing(false)} />
      )}
    </Container>
  );
}

export function AccountSettingsPage() {
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Account settings" />}>
          Account settings
        </Header>
      }
    >
      <SpaceBetween size="l">
        <PasswordPolicyContainer />
        <StsContainer />
      </SpaceBetween>
    </ContentLayout>
  );
}
