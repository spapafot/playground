import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { OpenedPoolSettings } from '../../authentication/components/PoolSettingsContent';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { useSettingsSave } from '../../authentication/components/use-settings-save';
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { EditFormLoader } from '../../EditFormLoader';
import { securityApi } from '../security-api';
import { securityKeys, useRiskSettings } from '../security-queries';
import type { RiskSettings } from '../security-types';
import { hasErrors } from './risk-settings-form';
import { RiskSettingsFields } from './RiskSettingsFields';
import { useRiskSettingsForm } from './use-risk-settings-form';

interface RiskResponsesFormProps {
  pool: UserPoolDetail;
  opened: RiskSettings | null;
}

function RiskResponsesForm({ pool, opened }: RiskResponsesFormProps) {
  const form = useRiskSettingsForm({
    queryKey: securityKeys.riskSettings(pool.id),
    opened,
    poolArn: pool.arn,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnPath = cognitoPaths.section(pool.id, 'threatProtection');
  const { submit, isSaving, failure } = useSettingsSave(securityApi.updateRiskSettings, {
    poolId: pool.id,
    returnPath,
    successMessage: `Risk responses for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the risk responses',
    onRefused: form.reloadAfter,
  });

  function onSubmit(): void {
    setHasSubmitted(true);
    if (form.changes && hasErrors(form.errors)) return;
    submit(form.changes);
  }

  return (
    <SettingsForm
      title="Edit risk responses"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <RiskSettingsFields form={form} showErrors={hasSubmitted} />
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditRiskResponsesPage() {
  const { poolId = '' } = useParams();
  const settings = useRiskSettings(poolId);
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <EditFormLoader query={settings} resourceLabel="risk responses">
          {(opened) => <RiskResponsesForm pool={pool} opened={opened} />}
        </EditFormLoader>
      )}
    </OpenedPoolSettings>
  );
}
