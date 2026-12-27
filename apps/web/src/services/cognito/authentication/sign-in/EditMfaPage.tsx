import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type ReactNode, useState } from 'react';
import { useParams } from 'react-router-dom';

import { useLoadedState } from '../../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../../components/ChangedElsewhereAlert';
import { RouterLink } from '../../../../components/RouterLink';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { MfaConfiguration, UserPoolDetail } from '../../cognito-types';
import { ESSENTIALS_PLAN_TEXT } from '../../plan-options';
import { authenticationApi } from '../authentication-api';
import { MFA_ENFORCEMENT_LABELS } from '../authentication-format';
import { authenticationKeys } from '../authentication-queries';
import type { MfaConfigDetail, MfaSettings } from '../authentication-types';
import { OptionCheckbox } from '../components/OptionCheckbox';
import { OpenedPoolAndMfaSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';

const ENFORCEMENT_DESCRIPTIONS: Record<MfaConfiguration, string> = {
  OFF: 'Users sign in with their first factor only.',
  OPTIONAL: 'Users can set up a second factor; those who do must use it to sign in.',
  ON: 'Every user must sign in with a second factor.',
};

const MFA_ENFORCEMENTS: readonly MfaConfiguration[] = ['OFF', 'OPTIONAL', 'ON'];

function SmsMethod({ pool }: { pool: UserPoolDetail }) {
  const hasSms = pool.smsConfiguration !== null;
  const methodsLink = (
    <RouterLink href={cognitoPaths.section(pool.id, 'authenticationMethods')}>
      Authentication methods
    </RouterLink>
  );
  // The emulator offers SMS MFA exactly when the pool has an SMS configuration (probed)
  return (
    <OptionCheckbox
      label="SMS message"
      description="Users receive a code in an SMS message to their phone number."
      checked={hasSms}
      isLocked
      hint={
        hasSms ? (
          <>Available while the user pool has an SMS configuration ({methodsLink}).</>
        ) : (
          <>Requires an SMS configuration. Set it up in {methodsLink}.</>
        )
      }
      onChange={() => undefined}
    />
  );
}

/** Cognito sends the codes of email MFA only with Amazon SES, and not on the Lite plan. */
function emailMfaRequirement(pool: UserPoolDetail): ReactNode | undefined {
  if (pool.tier === 'LITE') return ESSENTIALS_PLAN_TEXT;
  if (pool.emailConfiguration.sendingAccount === 'DEVELOPER') return undefined;
  return (
    <>
      Requires Amazon SES as the email provider. Set it up in{' '}
      <RouterLink href={cognitoPaths.section(pool.id, 'authenticationMethods')}>
        Authentication methods
      </RouterLink>
      .
    </>
  );
}

function toMfaSettings(mfaConfig: MfaConfigDetail): MfaSettings {
  return {
    enforcement: mfaConfig.mfaConfiguration,
    authenticatorApps: mfaConfig.authenticatorAppsEnabled,
    email: mfaConfig.emailEnabled,
  };
}

function MfaForm({ pool, mfaConfig }: { pool: UserPoolDetail; mfaConfig: MfaConfigDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const [enforcement, setEnforcement] = useState<MfaConfiguration>(mfaConfig.mfaConfiguration);
  const [authenticatorApps, setAuthenticatorApps] = useState(mfaConfig.authenticatorAppsEnabled);
  const emailRequirement = emailMfaRequirement(pool);
  const isMfaOn = mfaConfig.mfaConfiguration !== 'OFF';
  // A pool without MFA can still store the method, which it cannot turn on without Amazon SES
  const [email, setEmail] = useState(
    mfaConfig.emailEnabled && (isMfaOn || emailRequirement === undefined),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const loaded = useLoadedState(authenticationKeys.mfaConfig(pool.id), mfaConfig);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setMfa, {
    poolId: pool.id,
    returnPath,
    successMessage: `Multi-factor authentication for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update multi-factor authentication',
    onRefused: loaded.reloadAfter,
  });
  const hasMethod = authenticatorApps || email || pool.smsConfiguration !== null;
  const methodsError =
    enforcement !== 'OFF' && !hasMethod ? 'Choose at least one MFA method.' : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (methodsError) return;
    const opened = toMfaSettings(mfaConfig);
    // Turning MFA off turns off its methods, so there are none to send
    const edited: Partial<MfaSettings> =
      enforcement === 'OFF' ? { enforcement } : { enforcement, authenticatorApps, email };
    const changes = changesSince<Partial<MfaSettings>>(opened, { ...opened, ...edited });
    submit(
      changes && {
        ...(loaded.hasChanged ? edited : changes),
        loaded: toMfaSettings(loaded.state),
      },
    );
  }

  return (
    <SettingsForm
      title="Edit multi-factor authentication"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Multi-factor authentication</Header>}>
        <SpaceBetween size="l">
          <FormField label="MFA enforcement">
            <RadioGroup
              ariaLabel="MFA enforcement"
              value={enforcement}
              onChange={({ detail }) => setEnforcement(detail.value as MfaConfiguration)}
              items={MFA_ENFORCEMENTS.map((value) => ({
                value,
                label: MFA_ENFORCEMENT_LABELS[value],
                description: ENFORCEMENT_DESCRIPTIONS[value],
              }))}
            />
          </FormField>
          {enforcement === 'OFF' && isMfaOn && (
            <Alert type="info">
              Turning off MFA also turns off its methods. Users then sign in with their first factor
              only. To turn on MFA again, choose the methods again.
            </Alert>
          )}
          {enforcement !== 'OFF' && (
            <FormField
              label="MFA methods"
              description="Choose the second factors that users can sign in with."
              errorText={hasSubmitted ? methodsError : undefined}
            >
              <SpaceBetween size="s">
                <OptionCheckbox
                  label="Authenticator apps"
                  description="Users enter a time-based one-time password from an authenticator app."
                  checked={authenticatorApps}
                  onChange={setAuthenticatorApps}
                />
                <SmsMethod pool={pool} />
                <OptionCheckbox
                  label="Email message"
                  description="Users receive a code in an email message."
                  checked={email}
                  isAvailable={emailRequirement === undefined}
                  hint={emailRequirement}
                  onChange={setEmail}
                />
              </SpaceBetween>
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      {loaded.hasChanged && (
        <ChangedElsewhereAlert setting="Multi-factor authentication">
          Save again to replace the MFA enforcement and the MFA methods with the ones on this page,
          or cancel to see them.
        </ChangedElsewhereAlert>
      )}
    </SettingsForm>
  );
}

export function EditMfaPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolAndMfaSettings poolId={poolId}>
      {(pool, mfaConfig) => <MfaForm pool={pool} mfaConfig={mfaConfig} />}
    </OpenedPoolAndMfaSettings>
  );
}
