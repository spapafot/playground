import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import { cognitoKeys } from '../../cognito-queries';
import type { SmsSendingService, UserPoolDetail } from '../../cognito-types';
import { takenRoleNameError } from '../../identity-pools/role-form';
import { authenticationApi } from '../authentication-api';
import { REGION_OPTION } from '../authentication-format';
import { useIamRoleOptions } from '../authentication-queries';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import { formatRegion, SMS_SENDING_SERVICE_LABELS } from './methods-format';
import {
  type RoleChoice,
  type SmsFormErrors,
  type SmsFormState,
  toSmsFormState,
  toSmsSettings,
  validateSmsForm,
} from './sms-form';

/** The permission that the role needs, by service. */
const ROLE_ACTIONS: Record<SmsSendingService, string> = {
  SNS: 'sns:Publish',
  EUMS_SMS: 'sms-voice:SendTextMessage',
};

/** A pool made elsewhere can send its messages from another Region. */
function toRegionOption(region: string): SelectProps.Option {
  return { value: region, label: formatRegion(region) };
}

function roleListStatus(isPending: boolean, hasError: boolean): 'loading' | 'error' | 'finished' {
  if (hasError) return 'error';
  return isPending ? 'loading' : 'finished';
}

function RoleSelect({
  roleArn,
  action,
  errorText,
  onChange,
}: {
  roleArn: string;
  action: string;
  errorText?: string;
  onChange: (arn: string) => void;
}) {
  const roles = useIamRoleOptions();
  const options: SelectProps.Option[] = (roles.data ?? []).map((role) => ({
    value: role.arn,
    label: role.roleName,
    description: role.arn,
  }));
  const selected = options.find((option) => option.value === roleArn) ?? null;
  return (
    <FormField
      label="Existing IAM role"
      description={`The role must trust cognito-idp.amazonaws.com with the external ID below and allow ${action}.`}
      errorText={errorText}
    >
      <Select
        selectedOption={selected ?? (roleArn ? { value: roleArn, label: roleArn } : null)}
        options={options}
        placeholder="Choose an IAM role"
        filteringType="auto"
        statusType={roleListStatus(roles.isPending, roles.error !== null)}
        loadingText="Loading IAM roles"
        errorText={roles.error?.message}
        recoveryText="Retry"
        onLoadItems={() => void roles.refetch()}
        empty="No IAM roles"
        onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
      />
    </FormField>
  );
}

type FieldsProps = {
  state: SmsFormState;
  errors: SmsFormErrors;
  onChange: (changes: Partial<SmsFormState>) => void;
};

function RoleFields({ state, errors, onChange }: FieldsProps) {
  const action = ROLE_ACTIONS[state.sendingService];
  return (
    <SpaceBetween size="l">
      <FormField
        label="IAM role"
        description={`Cognito assumes this role to send SMS messages with ${SMS_SENDING_SERVICE_LABELS[state.sendingService]}.`}
      >
        <RadioGroup
          ariaLabel="IAM role"
          value={state.roleChoice}
          onChange={({ detail }) => onChange({ roleChoice: detail.value as RoleChoice })}
          items={[
            {
              value: 'new',
              label: 'Create a new IAM role',
              description: `Creates a role that trusts cognito-idp.amazonaws.com with the external ID below and allows ${action}.`,
            },
            { value: 'existing', label: 'Use an existing IAM role' },
          ]}
        />
      </FormField>
      {state.roleChoice === 'new' ? (
        <FormField
          label="IAM role name"
          constraintText="Up to 64 letters, numbers and the characters + = , . @ - _."
          errorText={errors.roleName}
        >
          <Input
            value={state.roleName}
            onChange={({ detail }) => onChange({ roleName: detail.value })}
          />
        </FormField>
      ) : (
        <RoleSelect
          roleArn={state.roleArn}
          action={action}
          errorText={errors.roleArn}
          onChange={(roleArn) => onChange({ roleArn })}
        />
      )}
      <FormField
        label="External ID"
        description="The value of sts:ExternalId that Cognito passes when it assumes the role."
        errorText={errors.externalId}
      >
        <Input
          value={state.externalId}
          onChange={({ detail }) => onChange({ externalId: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function MessagingFields({ state, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField
        label="Origination identity - optional"
        description="The phone number, or the ARN of the phone number, sender ID or phone pool, that sends the messages."
        errorText={errors.originationIdentity}
      >
        <Input
          value={state.originationIdentity}
          placeholder="+12065550100"
          onChange={({ detail }) => onChange({ originationIdentity: detail.value })}
        />
      </FormField>
      <FormField
        label="Configuration set - optional"
        description="The configuration set that logs the messages and their events."
        errorText={errors.configurationSet}
      >
        <Input
          value={state.configurationSet}
          onChange={({ detail }) => onChange({ configurationSet: detail.value })}
        />
      </FormField>
      <FormField
        label="India entity ID - optional"
        description="The ID of your organization in India's Distributed Ledger Technology (DLT) registration."
        errorText={errors.indiaEntityId}
      >
        <Input
          value={state.indiaEntityId}
          onChange={({ detail }) => onChange({ indiaEntityId: detail.value })}
        />
      </FormField>
      <FormField
        label="India template ID - optional"
        description="The ID of your message template in the DLT registration."
        errorText={errors.indiaTemplateId}
      >
        <Input
          value={state.indiaTemplateId}
          onChange={({ detail }) => onChange({ indiaTemplateId: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function SmsForm({ pool }: { pool: UserPoolDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'authenticationMethods');
  const loaded = useLoadedState(cognitoKeys.userPool(pool.id), pool);
  const [opened] = useState(() => toSmsFormState(pool));
  const [state, setState] = useState(opened);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure, error } = useSettingsSave(authenticationApi.setSms, {
    poolId: pool.id,
    returnPath,
    successMessage: `SMS configuration for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the SMS configuration',
    onRefused: loaded.reloadAfter,
  });
  const errors = validateSmsForm(state, opened, pool.smsConfiguration);
  const takenNameError =
    state.roleChoice === 'new' ? takenRoleNameError(error, state.roleName) : undefined;
  const shownErrors: SmsFormErrors = hasSubmitted
    ? { ...errors, roleName: errors.roleName ?? takenNameError }
    : {};
  const change = (changes: Partial<SmsFormState>) =>
    setState((current) => ({ ...current, ...changes }));

  function onSubmit(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== undefined)) return;
    const settings = toSmsSettings(state);
    const isSameService =
      pool.smsConfiguration?.sendingService === state.sendingService && !loaded.hasChanged;
    const changes = isSameService ? changesSince(toSmsSettings(opened), settings) : settings;
    submit(
      changes && {
        ...changes,
        loaded: loaded.state.smsConfiguration,
      },
    );
  }

  return (
    <SettingsForm
      title="Edit SMS configuration"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={takenNameError ? undefined : failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">SMS</Header>}>
        <SpaceBetween size="l">
          <FormField label="SMS sending service">
            <RadioGroup
              ariaLabel="SMS sending service"
              value={state.sendingService}
              onChange={({ detail }) =>
                change({ sendingService: detail.value as SmsSendingService })
              }
              items={[
                {
                  value: 'SNS',
                  label: SMS_SENDING_SERVICE_LABELS.SNS,
                  description: 'Send messages with the SMS settings of Amazon SNS in a Region.',
                },
                {
                  value: 'EUMS_SMS',
                  label: SMS_SENDING_SERVICE_LABELS.EUMS_SMS,
                  description:
                    'Choose the phone number or sender ID that sends the messages, and a configuration set.',
                },
              ]}
            />
          </FormField>
          <RoleFields state={state} errors={shownErrors} onChange={change} />
          {state.sendingService === 'SNS' ? (
            <FormField label="SNS Region">
              <Select
                selectedOption={toRegionOption(state.snsRegion)}
                options={[...new Set([REGION_OPTION.value, opened.snsRegion])].map(toRegionOption)}
                onChange={({ detail }) =>
                  change({ snsRegion: detail.selectedOption.value ?? REGION_OPTION.value })
                }
              />
            </FormField>
          ) : (
            <MessagingFields state={state} errors={shownErrors} onChange={change} />
          )}
        </SpaceBetween>
      </Container>
      {loaded.hasChanged && (
        <ChangedElsewhereAlert setting="The SMS configuration">
          Save again to replace the sending service, the IAM role with its external ID and all
          settings of the service with the ones on this page, or cancel to see them.
        </ChangedElsewhereAlert>
      )}
    </SettingsForm>
  );
}

export function EditSmsPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>{(pool) => <SmsForm pool={pool} />}</OpenedPoolSettings>
  );
}
