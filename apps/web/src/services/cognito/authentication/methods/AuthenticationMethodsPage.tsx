import Box from '@cloudscape-design/components/box';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs, {
  type KeyValuePairsProps,
} from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useParams } from 'react-router-dom';

import { CopyableValue } from '../../../../components/CopyableValue';
import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import type { UserPoolDetail } from '../../cognito-types';
import { authenticationPaths } from '../authentication-paths';
import { useMfaConfig } from '../authentication-queries';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsContainer } from '../components/SettingsContainer';
import { ValueList } from '../components/ValueList';
import {
  DEFAULT_USER_VERIFICATION,
  formatPasswordReuse,
  formatRegion,
  passwordRequirements,
  type RelyingPartyDomain,
  relyingPartyDomain,
  toEmailView,
  USER_VERIFICATION_LABELS,
} from './methods-format';

function EmailContainer({ pool }: { pool: UserPoolDetail }) {
  const email = toEmailView(pool);
  const isSes = pool.emailConfiguration.sendingAccount === 'DEVELOPER';
  const items: KeyValuePairsProps.Item[] = [
    { label: 'Email provider', value: email.provider },
    { label: 'SES Region', value: email.sesRegion },
    { label: 'FROM email address', value: email.fromAddress },
    ...(isSes ? [{ label: 'FROM sender name', value: email.senderName ?? EMPTY_VALUE }] : []),
    { label: 'REPLY-TO email address', value: email.replyToAddress ?? EMPTY_VALUE },
    ...(isSes
      ? [{ label: 'Configuration set', value: email.configurationSet ?? EMPTY_VALUE }]
      : []),
  ];
  return (
    <SettingsContainer
      title="Email"
      description="Configure how your user pool sends email messages to users."
      edit={{ href: authenticationPaths.edit(pool.id, 'email'), ariaLabel: 'Edit email' }}
    >
      <KeyValuePairs columns={3} items={items} />
    </SettingsContainer>
  );
}

/** "Origination identity" and "Configuration set" belong to End User Messaging SMS, which Playground does not configure. */
function SmsContainer({ pool }: { pool: UserPoolDetail }) {
  const sms = pool.smsConfiguration;
  return (
    <SettingsContainer
      title="SMS"
      description="Configure how your user pool sends SMS messages to your users. Recipient message and data rates apply."
      edit={{
        href: authenticationPaths.edit(pool.id, 'sms'),
        ariaLabel: 'Edit SMS configuration',
      }}
    >
      <KeyValuePairs
        columns={4}
        items={[
          {
            label: 'IAM role ARN',
            value: sms ? (
              <CopyableValue label="IAM role ARN" value={sms.snsCallerArn} />
            ) : (
              EMPTY_VALUE
            ),
          },
          { label: 'External ID', value: sms?.externalId ?? EMPTY_VALUE },
          { label: 'SNS Region', value: sms ? formatRegion(sms.snsRegion) : EMPTY_VALUE },
          { label: 'SMS sending service', value: sms ? 'Amazon SNS' : EMPTY_VALUE },
        ]}
      />
    </SettingsContainer>
  );
}

function PasswordPolicyContainer({ pool }: { pool: UserPoolDetail }) {
  const policy = pool.passwordPolicy;
  return (
    <SettingsContainer
      title="Password policy"
      description="Create a password policy to define the length and complexity of the passwords your users can set."
      edit={{
        href: authenticationPaths.edit(pool.id, 'passwordPolicy'),
        ariaLabel: 'Edit password policy',
      }}
    >
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Password minimum length', value: `${policy.minimumLength} character(s)` },
          {
            label: 'Temporary passwords set by administrators expire in',
            value: `${policy.temporaryPasswordValidityDays} day(s)`,
          },
          { label: 'Allow reuse of previous passwords', value: formatPasswordReuse(policy) },
          {
            label: 'Password requirements',
            value: <ValueList values={passwordRequirements(policy)} />,
          },
        ]}
      />
    </SettingsContainer>
  );
}

function RelyingPartyValue({ domain }: { domain: RelyingPartyDomain | null }) {
  if (!domain) return <>{EMPTY_VALUE}</>;
  if (domain.kind === 'third-party') return <>{domain.relyingPartyId}</>;
  return (
    <>
      <Box>{domain.kind === 'custom' ? 'Custom domain' : 'Cognito prefix domain'}</Box>
      <Box color="text-body-secondary">{domain.host}</Box>
    </>
  );
}

function PasskeyDetails({ pool }: { pool: UserPoolDetail }) {
  const { data: mfaConfig, error, refetch } = useMfaConfig(pool.id);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="passkey settings"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!mfaConfig) return <LoadingState text="Loading passkey settings" />;
  const userVerification = mfaConfig.webAuthn?.userVerification ?? DEFAULT_USER_VERIFICATION;
  return (
    <KeyValuePairs
      columns={3}
      items={[
        { label: 'User verification', value: USER_VERIFICATION_LABELS[userVerification] },
        {
          label: 'Domain for relying party ID',
          value: <RelyingPartyValue domain={relyingPartyDomain(pool, mfaConfig)} />,
        },
      ]}
    />
  );
}

function PasskeyContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="Passkey"
      description="Configure sign-in with biometrics, hardware keys, and authenticator apps."
      edit={{ href: authenticationPaths.edit(pool.id, 'passkey'), ariaLabel: 'Edit passkey' }}
    >
      <PasskeyDetails pool={pool} />
    </SettingsContainer>
  );
}

export function AuthenticationMethodsPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Authentication methods" />}>
          Authentication methods
        </Header>
      }
    >
      <PoolSettingsContent poolId={poolId}>
        {(pool) => (
          <SpaceBetween size="l">
            <EmailContainer pool={pool} />
            <SmsContainer pool={pool} />
            <PasswordPolicyContainer pool={pool} />
            <PasskeyContainer pool={pool} />
          </SpaceBetween>
        )}
      </PoolSettingsContent>
    </ContentLayout>
  );
}
