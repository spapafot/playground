import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { errorsOfChanges } from '../../errors-of-changes';
import { authenticationApi } from '../authentication-api';
import { REGION_OPTION } from '../authentication-format';
import { useIamRoleOptions } from '../authentication-queries';
import type { SmsSettings } from '../authentication-types';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import { formatRegion } from './methods-format';

type RoleChoice = 'new' | 'existing';

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;
const ROLE_NAME_INVALID_CHARACTERS = /[^\w+=,.@-]/g;
const MAX_ROLE_NAME_LENGTH = 64;
const ROLE_NAME_SUFFIX = '-SMS-Role';
const EXTERNAL_ID_PATTERN = /^[\w+=,.@:/-]{2,1224}$/;

/** "<pool name>-SMS-Role", with the characters IAM refuses in a role name replaced. */
export function defaultSmsRoleName(poolName: string): string {
  const base = poolName
    .replace(ROLE_NAME_INVALID_CHARACTERS, '-')
    .slice(0, MAX_ROLE_NAME_LENGTH - ROLE_NAME_SUFFIX.length);
  return `${base}${ROLE_NAME_SUFFIX}`;
}

interface SmsFormErrors {
  roleName?: string;
  roleArn?: string;
  externalId?: string;
}

/** A role from elsewhere can work without an external ID. A role made here trusts Cognito with one. */
function validateSmsForm(
  roleChoice: RoleChoice,
  roleName: string,
  roleArn: string | null,
  externalId: string,
  isExternalIdOptional: boolean,
): SmsFormErrors {
  const isMissingByChoice =
    isExternalIdOptional && roleChoice === 'existing' && externalId.trim() === '';
  return {
    roleName:
      roleChoice === 'new' && !ROLE_NAME_PATTERN.test(roleName.trim())
        ? 'Up to 64 letters, numbers and the characters + = , . @ - _.'
        : undefined,
    roleArn: roleChoice === 'existing' && !roleArn ? 'Choose an IAM role.' : undefined,
    externalId:
      isMissingByChoice || EXTERNAL_ID_PATTERN.test(externalId.trim())
        ? undefined
        : 'Enter 2 to 1224 letters, numbers and the characters + = , . @ : / - _.',
  };
}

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
  errorText,
  onChange,
}: {
  roleArn: string | null;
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
      description="The role must trust cognito-idp.amazonaws.com with the external ID below."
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

function SmsForm({ pool }: { pool: UserPoolDetail }) {
  const current = pool.smsConfiguration;
  const returnPath = cognitoPaths.section(pool.id, 'authenticationMethods');
  const [roleChoice, setRoleChoice] = useState<RoleChoice>(current ? 'existing' : 'new');
  const [roleName, setRoleName] = useState(() => defaultSmsRoleName(pool.name));
  const [roleArn, setRoleArn] = useState<string | null>(current?.snsCallerArn ?? null);
  const [externalId, setExternalId] = useState(() =>
    current ? (current.externalId ?? '') : crypto.randomUUID(),
  );
  const storedRegion = current?.snsRegion ?? REGION_OPTION.value;
  const [snsRegion, setSnsRegion] = useState(storedRegion);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setSms, {
    poolId: pool.id,
    returnPath,
    successMessage: `SMS configuration for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the SMS configuration',
  });
  const allErrors = validateSmsForm(
    roleChoice,
    roleName,
    roleArn,
    externalId,
    current !== null && current.externalId === null,
  );
  const errors: SmsFormErrors =
    current && roleChoice === 'existing'
      ? errorsOfChanges(
          allErrors,
          { roleName: '', roleArn: current.snsCallerArn, externalId: current.externalId ?? '' },
          { roleName: '', roleArn, externalId },
        )
      : allErrors;
  const shownErrors: SmsFormErrors = hasSubmitted ? errors : {};

  function onSubmit(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== undefined)) return;
    const role: SmsSettings['role'] =
      roleChoice === 'new'
        ? { type: 'new', name: roleName.trim() }
        : { type: 'existing', arn: roleArn ?? '' };
    const settings: SmsSettings = { role, externalId: externalId.trim(), snsRegion };
    if (!current) {
      submit(settings);
      return;
    }
    const loaded: SmsSettings = {
      role: { type: 'existing', arn: current.snsCallerArn },
      externalId: current.externalId ?? '',
      snsRegion: storedRegion,
    };
    submit(changesSince(loaded, settings));
  }

  return (
    <SettingsForm
      title="Edit SMS configuration"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">SMS</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="IAM role"
            description="Cognito assumes this role to send SMS messages with Amazon SNS."
          >
            <RadioGroup
              ariaLabel="IAM role"
              value={roleChoice}
              onChange={({ detail }) => setRoleChoice(detail.value as RoleChoice)}
              items={[
                {
                  value: 'new',
                  label: 'Create a new IAM role',
                  description:
                    'Creates a role that trusts cognito-idp.amazonaws.com with the external ID below and allows sns:Publish.',
                },
                { value: 'existing', label: 'Use an existing IAM role' },
              ]}
            />
          </FormField>
          {roleChoice === 'new' ? (
            <FormField
              label="IAM role name"
              constraintText="Up to 64 letters, numbers and the characters + = , . @ - _."
              errorText={shownErrors.roleName}
            >
              <Input value={roleName} onChange={({ detail }) => setRoleName(detail.value)} />
            </FormField>
          ) : (
            <RoleSelect roleArn={roleArn} errorText={shownErrors.roleArn} onChange={setRoleArn} />
          )}
          <FormField
            label="External ID"
            description="The value of sts:ExternalId that Cognito passes when it assumes the role."
            errorText={shownErrors.externalId}
          >
            <Input value={externalId} onChange={({ detail }) => setExternalId(detail.value)} />
          </FormField>
          <FormField label="SNS Region">
            <Select
              selectedOption={toRegionOption(snsRegion)}
              options={[...new Set([REGION_OPTION.value, storedRegion])].map(toRegionOption)}
              onChange={({ detail }) =>
                setSnsRegion(detail.selectedOption.value ?? REGION_OPTION.value)
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditSmsPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>{(pool) => <SmsForm pool={pool} />}</OpenedPoolSettings>
  );
}
