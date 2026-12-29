import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useParams } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { EMPTY_VALUE } from '../../../../config';
import type { UserPoolDetail } from '../../cognito-types';
import {
  ACR_LEVELS,
  defaultAcrValue,
  DEVICE_TRACKING_LABELS,
  deviceTrackingMode,
  formatEnabled,
  formatSignInOptions,
  MFA_ENFORCEMENT_LABELS,
  RECOVERY_DELIVERY_LABELS,
  recoveryDeliveryMethod,
} from '../authentication-format';
import { authenticationPaths } from '../authentication-paths';
import { useMfaConfig, useSessionTracking } from '../authentication-queries';
import { PoolSettingsContent } from '../components/PoolSettingsContent';
import { SettingsContainer } from '../components/SettingsContainer';
import { ValueList } from '../components/ValueList';
import {
  enabledMfaMethods,
  hasPasswordlessFactors,
  sortedFirstAuthFactors,
} from './sign-in-format';

function UserPoolSignInContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="Cognito user pool sign-in"
      description="Users can sign in using their email address, phone number, or user name. User attributes, group memberships, and security settings will be stored and configured in your user pool."
    >
      <KeyValuePairs
        items={[{ label: 'Cognito user pool sign-in options', value: formatSignInOptions(pool) }]}
      />
    </SettingsContainer>
  );
}

function ChoiceBasedSignInContainer({ pool }: { pool: UserPoolDetail }) {
  const isActive = hasPasswordlessFactors(pool.allowedFirstAuthFactors);
  return (
    <SettingsContainer
      title="Options for choice-based sign-in"
      description="With the USER_AUTH sign-in flow, users can choose their primary sign-in factor from a list of options like password, passwordless, and passkey. Choose the types of authentication that you want to allow for users' first authentication prompt."
      edit={{
        href: authenticationPaths.edit(pool.id, 'choiceBasedSignIn'),
        ariaLabel: 'Edit options for choice-based sign-in',
      }}
    >
      <KeyValuePairs
        columns={2}
        items={[
          {
            label: 'Passwordless status',
            value: (
              <StatusIndicator type={isActive ? 'success' : 'stopped'}>
                {isActive ? 'Active' : 'Inactive'}
              </StatusIndicator>
            ),
          },
          {
            label: 'Available choices',
            value: <ValueList values={sortedFirstAuthFactors(pool.allowedFirstAuthFactors)} />,
          },
        ]}
      />
    </SettingsContainer>
  );
}

function MfaDetails({ pool }: { pool: UserPoolDetail }) {
  const { data: mfaConfig, error, refetch } = useMfaConfig(pool.id);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="MFA configuration"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!mfaConfig) return <LoadingState text="Loading MFA configuration" />;
  const isOn = mfaConfig.mfaConfiguration !== 'OFF';
  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'MFA enforcement', value: MFA_ENFORCEMENT_LABELS[mfaConfig.mfaConfiguration] },
        ...(isOn
          ? [{ label: 'MFA methods', value: <ValueList values={enabledMfaMethods(mfaConfig)} /> }]
          : []),
      ]}
    />
  );
}

function MfaContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="Multi-factor authentication"
      description="Configure secure access to your app by enforcing multi-factor authentication (MFA) during the user sign-in process. MFA settings are applied to all app clients."
      edit={{
        href: authenticationPaths.edit(pool.id, 'mfa'),
        ariaLabel: 'Edit multi-factor authentication',
      }}
    >
      <MfaDetails pool={pool} />
    </SettingsContainer>
  );
}

function DeviceTrackingContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="Device tracking"
      description="Choose whether Cognito should store metadata from the devices your app's users have signed in with. Review a user's remembered devices in their user detail page. Users can assign friendly names to remembered devices to assist with MFA."
      edit={{
        href: authenticationPaths.edit(pool.id, 'deviceTracking'),
        ariaLabel: 'Edit device tracking',
      }}
    >
      <KeyValuePairs
        items={[
          {
            label: 'Remember user devices',
            value: DEVICE_TRACKING_LABELS[deviceTrackingMode(pool)],
          },
        ]}
      />
    </SettingsContainer>
  );
}

function SessionTrackingDetails({ poolId }: { poolId: string }) {
  const { data: sessionTracking, error, refetch } = useSessionTracking(poolId);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="session tracking"
        onRetry={() => void refetch()}
      />
    );
  }
  if (!sessionTracking) return <LoadingState text="Loading session tracking" />;
  return (
    <KeyValuePairs
      columns={2}
      items={[
        { label: 'User session tracking', value: formatEnabled(sessionTracking.isEnabled) },
        ...(sessionTracking.isEnabled
          ? [
              {
                label: 'Maximum active token sessions per user',
                value: sessionTracking.maxSessionsPerUser,
              },
            ]
          : []),
      ]}
    />
  );
}

function SessionTrackingContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="Session tracking"
      description="Choose whether Cognito tracks your users' token sessions and SSO sessions. With session tracking you can list and revoke a user's sessions, and limit active token sessions per user."
      edit={{
        href: authenticationPaths.edit(pool.id, 'sessionTracking'),
        ariaLabel: 'Edit session tracking',
      }}
    >
      <SessionTrackingDetails poolId={pool.id} />
    </SettingsContainer>
  );
}

function AccountRecoveryContainer({ pool }: { pool: UserPoolDetail }) {
  const method = recoveryDeliveryMethod(pool);
  return (
    <SettingsContainer
      title="User account recovery"
      description="Configure how users will recover their account when they forget their password. Recipient message and data rates apply."
      edit={{
        href: authenticationPaths.edit(pool.id, 'accountRecovery'),
        ariaLabel: 'Edit user account recovery',
      }}
    >
      <KeyValuePairs
        columns={2}
        items={[
          { label: 'Self-service account recovery', value: formatEnabled(method !== null) },
          {
            label: 'Recovery message delivery method',
            value: method ? RECOVERY_DELIVERY_LABELS[method] : EMPTY_VALUE,
          },
        ]}
      />
    </SettingsContainer>
  );
}

function AcrContainer({ pool }: { pool: UserPoolDetail }) {
  return (
    <SettingsContainer
      title="ACR configuration"
      description="Define custom URI values for each authentication assurance level. These values appear in the acr claim in ID tokens."
      hasInfo={false}
      edit={{
        href: authenticationPaths.edit(pool.id, 'acr'),
        ariaLabel: 'Edit ACR configuration',
      }}
    >
      <KeyValuePairs
        columns={4}
        items={ACR_LEVELS.map((level) => ({
          label: `Level ${level}`,
          value: pool.acrConfiguration[level] ?? defaultAcrValue(level),
        }))}
      />
    </SettingsContainer>
  );
}

export function SignInPage() {
  const { poolId = '' } = useParams();
  return (
    <ContentLayout
      header={
        <Header variant="h1" info={<InfoLink topic="Sign-in" />}>
          Sign-in
        </Header>
      }
    >
      <PoolSettingsContent poolId={poolId}>
        {(pool) => (
          <SpaceBetween size="l">
            <UserPoolSignInContainer pool={pool} />
            <ChoiceBasedSignInContainer pool={pool} />
            <MfaContainer pool={pool} />
            <DeviceTrackingContainer pool={pool} />
            <SessionTrackingContainer pool={pool} />
            <AccountRecoveryContainer pool={pool} />
            <AcrContainer pool={pool} />
          </SpaceBetween>
        )}
      </PoolSettingsContent>
    </ContentLayout>
  );
}
