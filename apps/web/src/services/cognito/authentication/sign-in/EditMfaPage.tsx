import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../../components/RouterLink';
import { cognitoPaths } from '../../cognito-paths';
import type { MfaConfiguration, UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import { MFA_ENFORCEMENT_LABELS } from '../authentication-format';
import type { MfaConfigDetail } from '../authentication-types';
import { OptionCheckbox } from '../components/OptionCheckbox';
import { PoolAndMfaContent } from '../components/PoolSettingsContent';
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

function MfaForm({ pool, mfaConfig }: { pool: UserPoolDetail; mfaConfig: MfaConfigDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'signIn');
  const [enforcement, setEnforcement] = useState<MfaConfiguration>(mfaConfig.mfaConfiguration);
  const [authenticatorApps, setAuthenticatorApps] = useState(mfaConfig.authenticatorAppsEnabled);
  const [email, setEmail] = useState(mfaConfig.emailEnabled);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving } = useSettingsSave(authenticationApi.setMfa, {
    poolId: pool.id,
    returnPath,
    successMessage: `Multi-factor authentication for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update multi-factor authentication',
  });
  const hasMethod = authenticatorApps || email || pool.smsConfiguration !== null;
  const methodsError =
    enforcement !== 'OFF' && !hasMethod ? 'Choose at least one MFA method.' : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (methodsError) return;
    submit({ enforcement, authenticatorApps, email });
  }

  return (
    <SettingsForm
      title="Edit multi-factor authentication"
      cancelPath={returnPath}
      isSubmitting={isSaving}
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
                  isAvailable={pool.tier !== 'LITE'}
                  hint={
                    pool.tier === 'LITE' ? 'Available on the Essentials and Plus plans.' : undefined
                  }
                  onChange={setEmail}
                />
              </SpaceBetween>
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditMfaPage() {
  const { poolId = '' } = useParams();
  return (
    <PoolAndMfaContent poolId={poolId}>
      {(pool, mfaConfig) => <MfaForm pool={pool} mfaConfig={mfaConfig} />}
    </PoolAndMfaContent>
  );
}
