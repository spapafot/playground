import Box from '@cloudscape-design/components/box';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { SettingsContainer } from '../../authentication/components/SettingsContainer';
import { useUserPool } from '../../cognito-queries';
import { securityPaths } from '../security-paths';
import { useRiskSettings } from '../security-queries';
import { RiskSettingsSummary } from './RiskSettingsSummary';

interface ClientThreatProtectionProps {
  poolId: string;
  clientId: string;
}

function ClientRiskSettings({ poolId, clientId }: ClientThreatProtectionProps) {
  const { data: settings, error, refetch } = useRiskSettings(poolId, clientId);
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
  if (settings === null) {
    return <Box>This app client uses the risk responses of its user pool.</Box>;
  }
  return <RiskSettingsSummary settings={settings} />;
}

/**
 * The app client's own risk responses, on its details page. Only the Plus plan has them. Built
 * without a capture.
 */
export function ClientThreatProtection({ poolId, clientId }: ClientThreatProtectionProps) {
  const { data: pool } = useUserPool(poolId);
  if (pool?.tier !== 'PLUS') return null;
  return (
    <SettingsContainer
      title="Threat protection"
      description="An app client can respond to risks in its own way, instead of as its user pool does."
      edit={{
        href: securityPaths.editClient(poolId, clientId),
        ariaLabel: 'Edit threat protection',
      }}
    >
      <ClientRiskSettings poolId={poolId} clientId={clientId} />
    </SettingsContainer>
  );
}
