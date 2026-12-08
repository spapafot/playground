import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { ecsPaths } from '../ecs-paths';
import type { AccountSettingsView } from './account-settings-api';
import {
  callerName,
  formatLogDriverMode,
  formatWaitPeriod,
  isTurnedOn,
  settingValue,
} from './account-settings-model';
import { useAccountSettings } from './account-settings-queries';

export const ACCOUNT_SETTINGS_TEXT = {
  account: 'The settings on this page apply to this specific IAM user or role.',
  awsvpcTrunking:
    'Amazon ECS awsvpc trunking increases the number of tasks that you can run in the awsvpc network mode for each EC2 instance in a specific EC2 instance type family.',
  containerInsights:
    'CloudWatch Container Insights is a monitoring and troubleshooting solution for containerized applications and microservices.',
  runtimeMonitoring: 'View your GuardDuty settings for Amazon ECS.',
  tagResourceAuthorization:
    'You can tag Amazon ECS resources with values that you define to help you organize and identify them. Use the Consistent Authorization Experience (CAE) to tag resources and grant permissions more easily to a resource across a group of people.',
  defaultLogDriverMode:
    "The default log delivery mode for containers that don't have a mode specified in the container definition.",
  fargateTaskRetirement: 'Configure how Fargate retires tasks for infrastructure maintenance.',
} as const;

export const ENHANCED_CONTAINER_INSIGHTS_LABEL = 'Container Insights with enhanced observability';

export function OnOffStatus({ value }: { value: string | undefined }) {
  if (value === undefined) return <>{EMPTY_VALUE}</>;
  return isTurnedOn(value) ? (
    <StatusIndicator type="success">Turned on</StatusIndicator>
  ) : (
    <StatusIndicator type="stopped">Turned off</StatusIndicator>
  );
}

function ContainerInsightsStatus({ value }: { value: string | undefined }) {
  if (value === 'enhanced') {
    return <StatusIndicator type="success">{ENHANCED_CONTAINER_INSIGHTS_LABEL}</StatusIndicator>;
  }
  return <OnOffStatus value={value} />;
}

interface SettingContainerProps {
  title: string;
  description: string;
  /** The Info link; the captured page has none on two containers. */
  hasInfo?: boolean;
  columns?: KeyValuePairsProps['columns'];
  items: { label: string; value: ReactNode }[];
}

function SettingContainer({
  title,
  description,
  hasInfo = true,
  columns = 1,
  items,
}: SettingContainerProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={hasInfo ? <InfoLink topic={title} /> : undefined}
          description={description}
        >
          {title}
        </Header>
      }
    >
      <KeyValuePairs columns={columns} items={items} />
    </Container>
  );
}

function SettingsContainers({ view }: { view: AccountSettingsView }) {
  const value = (name: string) => settingValue(view, name);
  return (
    <SpaceBetween size="l">
      <SettingContainer
        title="Account"
        description={ACCOUNT_SETTINGS_TEXT.account}
        items={[{ label: 'IAM user or role', value: callerName(view.principalArn) ?? EMPTY_VALUE }]}
      />
      <SettingContainer
        title="AWSVPC Trunking"
        description={ACCOUNT_SETTINGS_TEXT.awsvpcTrunking}
        items={[
          { label: 'AWSVPC Trunking', value: <OnOffStatus value={value('awsvpcTrunking')} /> },
        ]}
      />
      <SettingContainer
        title="CloudWatch Container Insights observability"
        description={ACCOUNT_SETTINGS_TEXT.containerInsights}
        items={[
          {
            label: 'CloudWatch Container Insights',
            value: <ContainerInsightsStatus value={value('containerInsights')} />,
          },
        ]}
      />
      <SettingContainer
        title="Amazon ECS Runtime Monitoring"
        description={ACCOUNT_SETTINGS_TEXT.runtimeMonitoring}
        hasInfo={false}
        items={[
          {
            label: 'Amazon ECS runtime monitoring',
            value: <OnOffStatus value={value('guardDutyActivate')} />,
          },
        ]}
      />
      <SettingContainer
        title="Resource Tagging Authorization"
        description={ACCOUNT_SETTINGS_TEXT.tagResourceAuthorization}
        items={[
          {
            label: 'Resource Tagging Authorization',
            value: <OnOffStatus value={value('tagResourceAuthorization')} />,
          },
        ]}
      />
      <SettingContainer
        title="Default log driver mode"
        description={ACCOUNT_SETTINGS_TEXT.defaultLogDriverMode}
        items={[
          {
            label: 'Default log driver mode',
            value: formatLogDriverMode(value('defaultLogDriverMode')),
          },
        ]}
      />
      <SettingContainer
        title="Fargate task retirement"
        description={ACCOUNT_SETTINGS_TEXT.fargateTaskRetirement}
        hasInfo={false}
        columns={2}
        items={[
          {
            label: 'Fargate task retirement wait period',
            value: formatWaitPeriod(value('fargateTaskRetirementWaitPeriod')),
          },
          {
            label: 'Fargate event windows',
            value: <OnOffStatus value={value('fargateEventWindows')} />,
          },
        ]}
      />
    </SpaceBetween>
  );
}

/** Account settings (captured): the effective value of each setting the emulator stores. */
export function AccountSettingsPage() {
  const navigate = useNavigate();
  const settings = useAccountSettings();

  function renderContent() {
    if (settings.error) {
      return (
        <ResourceErrorAlert
          error={settings.error}
          resourceLabel="account settings"
          onRetry={() => void settings.refetch()}
        />
      );
    }
    if (!settings.data) return <LoadingState text="Loading account settings" />;
    return <SettingsContainers view={settings.data} />;
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          actions={
            <Button
              disabled={!settings.data}
              onClick={() => navigate(ecsPaths.editAccountSettings)}
            >
              Update
            </Button>
          }
        >
          Account settings
        </Header>
      }
    >
      {renderContent()}
    </ContentLayout>
  );
}
