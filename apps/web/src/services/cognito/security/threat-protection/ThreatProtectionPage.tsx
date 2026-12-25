import Alert from '@cloudscape-design/components/alert';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { SettingsContainer } from '../../authentication/components/SettingsContainer';
import type { UserPoolDetail } from '../../cognito-types';
import { PlusPlanOffer } from '../PlusPlanOffer';
import { PoolSecurityPageLayout } from '../PoolSecurityPageLayout';
import { securityPaths } from '../security-paths';
import { useRiskSettings } from '../security-queries';
import { DEFAULT_RISK_SETTINGS } from './risk-settings-form';
import { RiskSettingsSummary } from './RiskSettingsSummary';
import { ENFORCEMENT_LABELS } from './threat-protection-format';

function PoolRiskSettings({ poolId }: { poolId: string }) {
  const { data: settings, error, refetch } = useRiskSettings(poolId);
  if (error) {
    return (
      <ResourceErrorAlert
        error={error}
        resourceLabel="risk responses"
        onRetry={() => void refetch()}
      />
    );
  }
  if (settings === undefined) return <LoadingState text="Loading risk responses" />;
  return <RiskSettingsSummary settings={settings ?? DEFAULT_RISK_SETTINGS} />;
}

function ThreatProtectionSettings({ pool }: { pool: UserPoolDetail }) {
  const { standardAuthMode, customAuthMode } = pool.threatProtection;
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        The emulator rates every sign-in as no risk and finds no compromised credentials. Of the
        risk responses, only the always-block IP addresses change a sign-in, with the enforcement
        mode &quot;Full function&quot;.
      </Alert>
      <SettingsContainer
        title="Enforcement mode"
        description="Choose whether threat protection only logs the risks of a sign-in or also responds to them."
        edit={{ href: securityPaths.editEnforcement(pool.id), ariaLabel: 'Edit enforcement mode' }}
      >
        <KeyValuePairs
          columns={2}
          items={[
            { label: 'Standard authentication', value: ENFORCEMENT_LABELS[standardAuthMode] },
            { label: 'Custom authentication', value: ENFORCEMENT_LABELS[customAuthMode] },
          ]}
        />
      </SettingsContainer>
      <SettingsContainer
        title="Risk responses"
        description="What Cognito does about compromised credentials and unusual sign-ins. App clients without settings of their own use these."
        edit={{ href: securityPaths.editResponses(pool.id), ariaLabel: 'Edit risk responses' }}
      >
        <PoolRiskSettings poolId={pool.id} />
      </SettingsContainer>
    </SpaceBetween>
  );
}

/** Captured for a user pool without the Plus plan. The settings are built without a capture. */
export function ThreatProtectionPage() {
  return (
    <PoolSecurityPageLayout title="Threat protection">
      {(pool) =>
        pool.tier === 'PLUS' ? (
          <ThreatProtectionSettings pool={pool} />
        ) : (
          <PlusPlanOffer pool={pool} purpose="to use threat protection!" />
        )
      }
    </PoolSecurityPageLayout>
  );
}
