import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { RouterLink } from '../../../../components/RouterLink';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationApi } from '../authentication-api';
import type { MfaConfigDetail, PasskeySettings, UserVerification } from '../authentication-types';
import { OpenedPoolAndMfaSettings } from '../components/PoolSettingsContent';
import { SettingsForm } from '../components/SettingsForm';
import { useSettingsSave } from '../components/use-settings-save';
import {
  DEFAULT_USER_VERIFICATION,
  ownDomainHosts,
  relyingPartyDomain,
  USER_VERIFICATION_LABELS,
} from './methods-format';

type DomainChoice = 'prefix' | 'custom' | 'third-party';

const MAX_RELYING_PARTY_ID_LENGTH = 127;
const RELYING_PARTY_ID_PATTERN = /^[a-zA-Z0-9.-]+$/;

function validateRelyingPartyId(value: string): string | undefined {
  const trimmed = value.trim();
  if (trimmed === '') return 'Enter the domain of your relying party, for example example.com.';
  if (!RELYING_PARTY_ID_PATTERN.test(trimmed)) {
    return 'Enter a domain name without a scheme, port or path: letters, numbers, hyphens (-) and periods (.).';
  }
  if (trimmed.length > MAX_RELYING_PARTY_ID_LENGTH) {
    return `Up to ${MAX_RELYING_PARTY_ID_LENGTH} characters.`;
  }
  return undefined;
}

function PasskeyForm({ pool, mfaConfig }: { pool: UserPoolDetail; mfaConfig: MfaConfigDetail }) {
  const returnPath = cognitoPaths.section(pool.id, 'authenticationMethods');
  const current = relyingPartyDomain(pool, mfaConfig);
  const hosts = ownDomainHosts(pool);
  const [userVerification, setUserVerification] = useState<UserVerification>(
    mfaConfig.webAuthn?.userVerification ?? DEFAULT_USER_VERIFICATION,
  );
  const [domainChoice, setDomainChoice] = useState<DomainChoice>(current?.kind ?? 'third-party');
  const [relyingPartyId, setRelyingPartyId] = useState(
    current?.kind === 'third-party' ? current.relyingPartyId : '',
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const { submit, isSaving, failure } = useSettingsSave(authenticationApi.setPasskey, {
    poolId: pool.id,
    returnPath,
    successMessage: `Passkey settings for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the passkey settings',
  });
  const relyingPartyError =
    domainChoice === 'third-party' ? validateRelyingPartyId(relyingPartyId) : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (relyingPartyError) return;
    const ownHost = domainChoice === 'third-party' ? null : hosts[domainChoice];
    const id = ownHost ?? relyingPartyId.trim();
    const settings: PasskeySettings = { userVerification, relyingPartyId: id };
    if (!mfaConfig.webAuthn) {
      submit(settings);
      return;
    }
    // Without a relying party ID of its own, the pool uses its own domain already
    const loaded: PasskeySettings = {
      userVerification: mfaConfig.webAuthn.userVerification,
      relyingPartyId: mfaConfig.webAuthn.relyingPartyId ?? hosts.prefix ?? hosts.custom ?? '',
    };
    submit(changesSince(loaded, settings));
  }

  return (
    <SettingsForm
      title="Edit passkey"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Passkey</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="User verification"
            description="Choose whether passkeys must verify the user, for example with a fingerprint or a PIN."
          >
            <RadioGroup
              ariaLabel="User verification"
              value={userVerification}
              onChange={({ detail }) => setUserVerification(detail.value as UserVerification)}
              items={[
                {
                  value: 'preferred',
                  label: USER_VERIFICATION_LABELS.preferred,
                  description: 'Authenticators verify the user when they can.',
                },
                {
                  value: 'required',
                  label: USER_VERIFICATION_LABELS.required,
                  description: 'Sign-in fails with an authenticator that cannot verify the user.',
                },
              ]}
            />
          </FormField>
          <FormField
            label="Domain for relying party ID"
            description="Passkeys are bound to this domain. Users sign in with a passkey only on this domain and its subdomains."
            constraintText={
              hosts.prefix || hosts.custom ? undefined : (
                <>
                  This user pool has no domain of its own. Create one on the{' '}
                  <RouterLink href={cognitoPaths.section(pool.id, 'domain')}>Domain</RouterLink>{' '}
                  page.
                </>
              )
            }
          >
            <RadioGroup
              ariaLabel="Domain for relying party ID"
              value={domainChoice}
              onChange={({ detail }) => setDomainChoice(detail.value as DomainChoice)}
              items={[
                {
                  value: 'prefix',
                  label: 'Cognito prefix domain',
                  description: hosts.prefix ?? undefined,
                  disabled: !hosts.prefix,
                },
                {
                  value: 'custom',
                  label: 'Custom domain',
                  description: hosts.custom ?? undefined,
                  disabled: !hosts.custom,
                },
                {
                  value: 'third-party',
                  label: 'Third-party domain',
                  description: 'A domain that your application runs on, for example example.com.',
                },
              ]}
            />
          </FormField>
          {domainChoice === 'third-party' && (
            <FormField
              label="Relying party ID"
              errorText={hasSubmitted ? relyingPartyError : undefined}
            >
              <Input
                value={relyingPartyId}
                placeholder="example.com"
                onChange={({ detail }) => setRelyingPartyId(detail.value)}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

export function EditPasskeyPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolAndMfaSettings poolId={poolId}>
      {(pool, mfaConfig) => <PasskeyForm pool={pool} mfaConfig={mfaConfig} />}
    </OpenedPoolAndMfaSettings>
  );
}
