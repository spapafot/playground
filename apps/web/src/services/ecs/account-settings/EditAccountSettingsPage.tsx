import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { EMPTY_VALUE } from '../../../config';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ecsPaths } from '../ecs-paths';
import type { AccountSettingsView } from './account-settings-api';
import {
  callerName,
  changedSettings,
  RETIREMENT_WAIT_PERIODS,
  settingValue,
  toFormValues,
  type AccountSettingsFormValues,
  type ContainerInsightsValue,
  type LogDriverMode,
  type RetirementWaitPeriod,
} from './account-settings-model';
import { useAccountSettings, useUpdateAccountSettings } from './account-settings-queries';
import {
  ACCOUNT_SETTINGS_TEXT,
  ENHANCED_CONTAINER_INSIGHTS_LABEL,
  OnOffStatus,
} from './AccountSettingsPage';

const CONTAINER_INSIGHTS_ITEMS: { value: ContainerInsightsValue; label: string }[] = [
  { value: 'enhanced', label: ENHANCED_CONTAINER_INSIGHTS_LABEL },
  { value: 'enabled', label: 'Container Insights' },
  { value: 'disabled', label: 'Turned off' },
];
const LOG_DRIVER_MODE_ITEMS: { value: LogDriverMode; label: string }[] = [
  { value: 'blocking', label: 'Blocking' },
  { value: 'non-blocking', label: 'Non-blocking' },
];
const WAIT_PERIOD_OPTIONS = RETIREMENT_WAIT_PERIODS.map((period) => ({
  value: period,
  label: `${period} days`,
}));

function SettingContainer({
  title,
  description,
  hasInfo = true,
  children,
}: {
  title: string;
  description: string;
  hasInfo?: boolean;
  children: ReactNode;
}) {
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
      {children}
    </Container>
  );
}

function OnOffToggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <FormField label={label}>
      <Toggle
        checked={checked}
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.checked)}
      >
        {checked ? 'Turned on' : 'Turned off'}
      </Toggle>
    </FormField>
  );
}

function AccountSettingsForm({ view }: { view: AccountSettingsView }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const update = useUpdateAccountSettings();
  const [initialValues] = useState(() => toFormValues(view));
  const [values, setValues] = useState(initialValues);

  function change(changes: Partial<AccountSettingsFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    const changes = changedSettings(initialValues, values);
    if (changes.length === 0) {
      navigate(ecsPaths.accountSettings);
      return;
    }
    update.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: 'Account settings updated.' });
        navigate(ecsPaths.accountSettings);
      },
      onError: (error) => reportError(error, 'Failed to update account settings'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Update account settings</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={update.isPending}
            onCancel={() => navigate(ecsPaths.accountSettings)}
          />
        }
      >
        <SpaceBetween size="l">
          <SettingContainer title="Account" description={ACCOUNT_SETTINGS_TEXT.account}>
            <KeyValuePairs
              items={[
                {
                  label: 'IAM user or role',
                  value: callerName(view.principalArn) ?? EMPTY_VALUE,
                },
              ]}
            />
          </SettingContainer>
          <SettingContainer
            title="AWSVPC Trunking"
            description={ACCOUNT_SETTINGS_TEXT.awsvpcTrunking}
          >
            <OnOffToggle
              label="AWSVPC Trunking"
              checked={values.awsvpcTrunking}
              onChange={(awsvpcTrunking) => change({ awsvpcTrunking })}
            />
          </SettingContainer>
          <SettingContainer
            title="CloudWatch Container Insights observability"
            description={ACCOUNT_SETTINGS_TEXT.containerInsights}
          >
            <FormField label="CloudWatch Container Insights">
              <RadioGroup
                ariaLabel="CloudWatch Container Insights"
                value={values.containerInsights}
                items={CONTAINER_INSIGHTS_ITEMS}
                onChange={({ detail }) =>
                  change({ containerInsights: detail.value as ContainerInsightsValue })
                }
              />
            </FormField>
          </SettingContainer>
          <SettingContainer
            title="Amazon ECS Runtime Monitoring"
            description={ACCOUNT_SETTINGS_TEXT.runtimeMonitoring}
            hasInfo={false}
          >
            <KeyValuePairs
              items={[
                {
                  label: 'Amazon ECS runtime monitoring',
                  value: <OnOffStatus value={settingValue(view, 'guardDutyActivate')} />,
                },
              ]}
            />
          </SettingContainer>
          <SettingContainer
            title="Resource Tagging Authorization"
            description={ACCOUNT_SETTINGS_TEXT.tagResourceAuthorization}
          >
            <OnOffToggle
              label="Resource Tagging Authorization"
              checked={values.tagResourceAuthorization}
              onChange={(tagResourceAuthorization) => change({ tagResourceAuthorization })}
            />
          </SettingContainer>
          <SettingContainer
            title="Default log driver mode"
            description={ACCOUNT_SETTINGS_TEXT.defaultLogDriverMode}
          >
            <FormField label="Default log driver mode">
              <RadioGroup
                ariaLabel="Default log driver mode"
                value={values.defaultLogDriverMode}
                items={LOG_DRIVER_MODE_ITEMS}
                onChange={({ detail }) =>
                  change({ defaultLogDriverMode: detail.value as LogDriverMode })
                }
              />
            </FormField>
          </SettingContainer>
          <SettingContainer
            title="Fargate task retirement"
            description={ACCOUNT_SETTINGS_TEXT.fargateTaskRetirement}
            hasInfo={false}
          >
            <SpaceBetween size="l">
              <FormField label="Fargate task retirement wait period">
                <Select
                  ariaLabel="Fargate task retirement wait period"
                  selectedOption={
                    WAIT_PERIOD_OPTIONS.find(
                      (option) => option.value === values.fargateTaskRetirementWaitPeriod,
                    ) ?? null
                  }
                  options={WAIT_PERIOD_OPTIONS}
                  onChange={({ detail }) =>
                    change({
                      fargateTaskRetirementWaitPeriod: detail.selectedOption
                        .value as RetirementWaitPeriod,
                    })
                  }
                />
              </FormField>
              <OnOffToggle
                label="Fargate event windows"
                checked={values.fargateEventWindows}
                onChange={(fargateEventWindows) => change({ fargateEventWindows })}
              />
            </SpaceBetween>
          </SettingContainer>
        </SpaceBetween>
      </Form>
    </form>
  );
}

/**
 * Update account settings (built without a capture): one PutAccountSetting per changed setting.
 * GuardDuty runtime monitoring stays read-only: the emulator refuses to change it.
 */
export function EditAccountSettingsPage() {
  const settings = useAccountSettings();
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
  return <AccountSettingsForm view={settings.data} />;
}
