import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../../components/RouterLink';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import { FIRST_AUTH_FACTOR_LABELS, FIRST_AUTH_FACTOR_ORDER } from '../authentication-format';
import type { FirstAuthFactor, MfaConfigDetail } from '../authentication-types';
import { OptionCheckbox } from '../components/OptionCheckbox';
import { OpenedPoolAndMfaSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import { hasPasskeyRelyingParty } from './sign-in-format';

const FACTOR_DESCRIPTIONS: Record<FirstAuthFactor, string> = {
  PASSWORD: 'Users sign in with their password. Password sign-in is always available.',
  EMAIL_OTP: 'Users sign in with a code that Cognito sends to their email address.',
  SMS_OTP: 'Users sign in with a code that Cognito sends to their phone number.',
  WEB_AUTHN: 'Users sign in with a passkey: biometrics, a hardware key or an authenticator app.',
};

function methodsLink(pool: UserPoolDetail, text: string): ReactNode {
  return (
    <RouterLink href={cognitoPaths.section(pool.id, 'authenticationMethods')}>{text}</RouterLink>
  );
}

function unavailableReason(
  factor: FirstAuthFactor,
  pool: UserPoolDetail,
  mfaConfig: MfaConfigDetail,
): ReactNode | undefined {
  if (factor === 'PASSWORD') return undefined;
  if (pool.tier === 'LITE') return 'Not available on the Lite plan.';
  if (factor === 'SMS_OTP' && !pool.smsConfiguration) {
    return (
      <>
        Requires an SMS configuration. Set it up in {methodsLink(pool, 'Authentication methods')}.
      </>
    );
  }
  if (factor === 'WEB_AUTHN' && !hasPasskeyRelyingParty(pool, mfaConfig)) {
    return (
      <>
        Requires a domain for the passkey relying party. Set it up in{' '}
        {methodsLink(pool, 'Authentication methods')}.
      </>
    );
  }
  return undefined;
}

function ChoiceBasedSignInForm({
  pool,
  mfaConfig,
}: {
  pool: UserPoolDetail;
  mfaConfig: MfaConfigDetail;
}) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const [loaded] = useState<FirstAuthFactor[]>(() =>
    FIRST_AUTH_FACTOR_ORDER.filter(
      (factor) => factor === 'PASSWORD' || pool.allowedFirstAuthFactors.includes(factor),
    ),
  );
  const [factors, setFactors] = useState(loaded);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setSignInFactors, {
    poolId: pool.id,
    returnPath,
    successMessage: `Choice-based sign-in for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update choice-based sign-in',
  });

  function toggle(factor: FirstAuthFactor, checked: boolean): void {
    setFactors((previous) =>
      FIRST_AUTH_FACTOR_ORDER.filter((option) =>
        option === factor ? checked : previous.includes(option),
      ),
    );
  }

  function onSubmit(): void {
    const hasChanged = factors.join() !== loaded.join();
    submit(hasChanged ? { allowedFirstAuthFactors: factors, loaded } : undefined);
  }

  return (
    <SettingsForm
      title="Edit options for choice-based sign-in"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      {pool.tier === 'LITE' && (
        <Alert type="info" header="Choice-based sign-in is not available on the Lite plan">
          Passwordless and passkey sign-in need the Essentials or Plus plan. Change the plan on the{' '}
          <RouterLink href={cognitoPaths.section(pool.id, 'featurePlan')}>Feature plan</RouterLink>{' '}
          page.
        </Alert>
      )}
      <Container header={<Header variant="h2">Options for choice-based sign-in</Header>}>
        <FormField
          label="Available choices"
          description="Choose the types of authentication that you want to allow for users' first authentication prompt."
        >
          <SpaceBetween size="s">
            {FIRST_AUTH_FACTOR_ORDER.map((factor) => (
              <OptionCheckbox
                key={factor}
                label={FIRST_AUTH_FACTOR_LABELS[factor]}
                description={FACTOR_DESCRIPTIONS[factor]}
                checked={factors.includes(factor)}
                isLocked={factor === 'PASSWORD'}
                isAvailable={unavailableReason(factor, pool, mfaConfig) === undefined}
                hint={unavailableReason(factor, pool, mfaConfig)}
                onChange={(checked) => toggle(factor, checked)}
              />
            ))}
          </SpaceBetween>
        </FormField>
      </Container>
    </SettingsForm>
  );
}

export function EditChoiceBasedSignInPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolAndMfaSettings poolId={poolId}>
      {(pool, mfaConfig) => <ChoiceBasedSignInForm pool={pool} mfaConfig={mfaConfig} />}
    </OpenedPoolAndMfaSettings>
  );
}
