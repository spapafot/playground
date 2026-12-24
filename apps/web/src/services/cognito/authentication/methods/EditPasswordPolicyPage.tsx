import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../../components/RouterLink';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import type { PasswordPolicySettings } from '../authentication-types';
import { parseWholeNumber, validateWholeNumberInRange } from '../authentication-validation';
import { OpenedPoolSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import { PASSWORD_REQUIREMENTS, type PasswordRequirementKey } from './methods-format';

// The limits Cognito and the emulator enforce
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 99;
const MAX_TEMPORARY_PASSWORD_DAYS = 365;
const MIN_PASSWORD_HISTORY = 1;
const MAX_PASSWORD_HISTORY = 24;
const DEFAULT_PASSWORD_HISTORY = 5;

type Requirements = Record<PasswordRequirementKey, boolean>;

interface PasswordFormErrors {
  minimumLength?: string;
  temporaryDays?: string;
  historySize?: string;
}

function PasswordHistoryField({
  pool,
  preventReuse,
  historySize,
  errorText,
  onPreventReuseChange,
  onHistorySizeChange,
}: {
  pool: UserPoolDetail;
  preventReuse: boolean;
  historySize: string;
  errorText?: string;
  onPreventReuseChange: (value: boolean) => void;
  onHistorySizeChange: (value: string) => void;
}) {
  // Only offered from the Essentials plan; a Lite pool can still turn an existing history off
  const isLite = pool.tier === 'LITE';
  return (
    <SpaceBetween size="s">
      <FormField
        label="Password history"
        constraintText={
          isLite ? (
            <>
              Available on the Essentials and Plus plans. Change the plan on the{' '}
              <RouterLink href={cognitoPaths.section(pool.id, 'featurePlan')}>
                Feature plan
              </RouterLink>{' '}
              page.
            </>
          ) : undefined
        }
      >
        <Checkbox
          checked={preventReuse}
          disabled={isLite && !preventReuse}
          description="Users cannot set a password they used recently."
          onChange={({ detail }) => onPreventReuseChange(detail.checked)}
        >
          Prevent use of previous passwords
        </Checkbox>
      </FormField>
      {preventReuse && (
        <FormField
          label="Number of previous passwords to prevent"
          constraintText={`From ${MIN_PASSWORD_HISTORY} to ${MAX_PASSWORD_HISTORY}.`}
          errorText={errorText}
        >
          <Input
            type="number"
            inputMode="numeric"
            value={historySize}
            onChange={({ detail }) => onHistorySizeChange(detail.value)}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function PasswordPolicyForm({ pool }: { pool: UserPoolDetail }) {
  const policy = pool.passwordPolicy;
  const returnPath = cognitoPaths.section(pool.id, 'authenticationMethods');
  const [minimumLength, setMinimumLength] = useState(String(policy.minimumLength));
  const [requirements, setRequirements] = useState<Requirements>({
    requireNumbers: policy.requireNumbers,
    requireSymbols: policy.requireSymbols,
    requireUppercase: policy.requireUppercase,
    requireLowercase: policy.requireLowercase,
  });
  const [temporaryDays, setTemporaryDays] = useState(String(policy.temporaryPasswordValidityDays));
  const [preventReuse, setPreventReuse] = useState(policy.passwordHistorySize !== null);
  const [historySize, setHistorySize] = useState(
    String(policy.passwordHistorySize ?? DEFAULT_PASSWORD_HISTORY),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setPasswordPolicy, {
    poolId: pool.id,
    returnPath,
    successMessage: `Password policy for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the password policy',
  });

  const errors: PasswordFormErrors = {
    minimumLength: validateWholeNumberInRange(
      minimumLength,
      MIN_PASSWORD_LENGTH,
      MAX_PASSWORD_LENGTH,
    ),
    temporaryDays: validateWholeNumberInRange(temporaryDays, 0, MAX_TEMPORARY_PASSWORD_DAYS),
    historySize: preventReuse
      ? validateWholeNumberInRange(historySize, MIN_PASSWORD_HISTORY, MAX_PASSWORD_HISTORY)
      : undefined,
  };
  const shownErrors: PasswordFormErrors = hasSubmitted ? errors : {};

  function onSubmit(): void {
    setHasSubmitted(true);
    if (Object.values(errors).some((error) => error !== undefined)) return;
    submit(
      changesSince<PasswordPolicySettings>(policy, {
        minimumLength: parseWholeNumber(minimumLength) ?? MIN_PASSWORD_LENGTH,
        ...requirements,
        temporaryPasswordValidityDays: parseWholeNumber(temporaryDays) ?? 0,
        passwordHistorySize: preventReuse ? parseWholeNumber(historySize) : null,
      }),
    );
  }

  return (
    <SettingsForm
      title="Edit password policy"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Password policy</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Password minimum length"
            constraintText={`From ${MIN_PASSWORD_LENGTH} to ${MAX_PASSWORD_LENGTH} characters.`}
            errorText={shownErrors.minimumLength}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={minimumLength}
              onChange={({ detail }) => setMinimumLength(detail.value)}
            />
          </FormField>
          <FormField label="Password requirements">
            <SpaceBetween size="xs">
              {PASSWORD_REQUIREMENTS.map(({ key, text }) => (
                <Checkbox
                  key={key}
                  checked={requirements[key]}
                  onChange={({ detail }) =>
                    setRequirements((previous) => ({ ...previous, [key]: detail.checked }))
                  }
                >
                  {text}
                </Checkbox>
              ))}
            </SpaceBetween>
          </FormField>
          <FormField
            label="Temporary passwords set by administrators expire in"
            constraintText={`Days, from 0 to ${MAX_TEMPORARY_PASSWORD_DAYS}.`}
            errorText={shownErrors.temporaryDays}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={temporaryDays}
              onChange={({ detail }) => setTemporaryDays(detail.value)}
            />
          </FormField>
          <PasswordHistoryField
            pool={pool}
            preventReuse={preventReuse}
            historySize={historySize}
            errorText={shownErrors.historySize}
            onPreventReuseChange={setPreventReuse}
            onHistorySizeChange={setHistorySize}
          />
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditPasswordPolicyPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => <PasswordPolicyForm pool={pool} />}
    </OpenedPoolSettings>
  );
}
