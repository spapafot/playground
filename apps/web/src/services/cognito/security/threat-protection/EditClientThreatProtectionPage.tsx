import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { AppClientLoader } from '../../applications/app-clients/AppClientLoader';
import { applicationsPaths } from '../../applications/applications-paths';
import type { AppClientDetail } from '../../applications/applications-types';
import { OpenedPoolSettings } from '../../authentication/components/PoolSettingsContent';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { useSettingsSave } from '../../authentication/components/use-settings-save';
import type { UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
import { securityApi } from '../security-api';
import { securityKeys, useRiskSettings } from '../security-queries';
import type { RiskSettings, RiskSettingsChanges } from '../security-types';
import { DEFAULT_RISK_SETTINGS, hasErrors, isAllDefaults } from './risk-settings-form';
import { RiskSettingsFields } from './RiskSettingsFields';
import { useRiskSettingsForm } from './use-risk-settings-form';

type SettingsSource = 'pool' | 'client';

interface ClientThreatProtectionFormProps {
  pool: UserPoolDetail;
  appClient: AppClientDetail;
  poolSettings: RiskSettings;
  /** Null while the app client follows its user pool. */
  clientSettings: RiskSettings | null;
}

function ClientThreatProtectionForm({
  pool,
  appClient,
  poolSettings,
  clientSettings,
}: ClientThreatProtectionFormProps) {
  const { clientId, clientName } = appClient;
  const form = useRiskSettingsForm({
    queryKey: securityKeys.riskSettings(pool.id, clientId),
    opened: clientSettings,
    startWith: clientSettings ?? poolSettings,
    poolArn: pool.arn,
  });
  const [source, setSource] = useState<SettingsSource>(clientSettings ? 'client' : 'pool');
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnPath = applicationsPaths.appClient(pool.id, clientId);
  const { submit, isSaving, failure } = useSettingsSave(
    (poolId, changes: RiskSettingsChanges | null) =>
      changes
        ? securityApi.updateRiskSettings(poolId, changes, clientId)
        : securityApi.clearClientRiskSettings(poolId, clientId),
    {
      poolId: pool.id,
      returnPath,
      successMessage: `Threat protection of ${clientName} updated.`,
      failureHeader: 'Failed to update threat protection',
      onRefused: form.reloadAfter,
    },
  );
  // Cognito cannot tell an app client without a custom setting from one that follows its pool
  const sourceError = isAllDefaults(form.settings)
    ? 'Choose at least one custom setting, or use the settings of the user pool.'
    : undefined;

  function onSubmit(): void {
    setHasSubmitted(true);
    if (source === 'pool') {
      submit(form.isStored ? null : undefined);
      return;
    }
    if (sourceError || (form.changes && hasErrors(form.errors))) return;
    submit(form.changes);
  }

  return (
    <SettingsForm
      title="Edit threat protection"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Threat protection</Header>}>
        <FormField
          label="Risk responses"
          errorText={hasSubmitted && source === 'client' ? sourceError : undefined}
        >
          <RadioGroup
            ariaLabel="Risk responses"
            value={source}
            items={[
              { value: 'pool', label: 'Use the settings of the user pool' },
              { value: 'client', label: 'Use settings for this app client' },
            ]}
            onChange={({ detail }) => setSource(detail.value === 'client' ? 'client' : 'pool')}
          />
        </FormField>
      </Container>
      {source === 'client' && <RiskSettingsFields form={form} showErrors={hasSubmitted} />}
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditClientThreatProtectionPage() {
  const { poolId = '', clientId = '' } = useParams();
  const poolSettings = useRiskSettings(poolId);
  const clientSettings = useRiskSettings(poolId, clientId);
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <AppClientLoader poolId={poolId} clientId={clientId}>
          {(appClient) => (
            <EditFormLoader query={poolSettings} resourceLabel="risk responses">
              {(openedPoolSettings) => (
                <EditFormLoader query={clientSettings} resourceLabel="risk responses">
                  {(openedClientSettings) => (
                    <ClientThreatProtectionForm
                      pool={pool}
                      appClient={appClient}
                      poolSettings={openedPoolSettings ?? DEFAULT_RISK_SETTINGS}
                      clientSettings={openedClientSettings}
                    />
                  )}
                </EditFormLoader>
              )}
            </EditFormLoader>
          )}
        </AppClientLoader>
      )}
    </OpenedPoolSettings>
  );
}
