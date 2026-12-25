import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { OpenedPoolSettings } from '../../authentication/components/PoolSettingsContent';
import { SettingsForm } from '../../authentication/components/SettingsForm';
import { useSettingsSave } from '../../authentication/components/use-settings-save';
import { changesSince } from '../../changes-since';
import { cognitoPaths } from '../../cognito-paths';
import type { ThreatProtectionMode, UserPoolDetail } from '../../cognito-types';
import { securityApi } from '../security-api';
import type { ThreatProtectionModes } from '../security-types';
import { ENFORCEMENT_LABELS } from './threat-protection-format';

const MODES: readonly ThreatProtectionMode[] = ['OFF', 'AUDIT', 'ENFORCED'];
const MODE_DESCRIPTIONS: Record<ThreatProtectionMode, string> = {
  OFF: 'Cognito does not evaluate the sign-ins.',
  AUDIT: 'Cognito logs the risks of each sign-in and takes no action.',
  ENFORCED: 'Cognito logs the risks of each sign-in and responds to them.',
};

const CUSTOM_MODE_OF_COGNITO: ThreatProtectionMode = 'AUDIT';

function customOffDisabledReason(
  opened: ThreatProtectionMode,
  standardAuthMode: ThreatProtectionMode,
): string | undefined {
  if (opened !== 'OFF') {
    return "Threat protection for custom authentication can't be turned off again.";
  }
  return standardAuthMode === 'OFF'
    ? undefined
    : 'Threat protection for standard authentication includes custom authentication.';
}

interface ModeFieldProps {
  label: string;
  description: string;
  value: ThreatProtectionMode;
  /** Why "No enforcement" cannot be chosen. */
  offDisabledReason?: string;
  onChange: (mode: ThreatProtectionMode) => void;
}

function ModeField({ label, description, value, offDisabledReason, onChange }: ModeFieldProps) {
  return (
    <FormField label={label} description={description}>
      <RadioGroup
        ariaLabel={label}
        value={value}
        items={MODES.map((mode) => {
          const isDisabled = mode === 'OFF' && offDisabledReason !== undefined;
          return {
            value: mode,
            label: ENFORCEMENT_LABELS[mode],
            description: isDisabled ? offDisabledReason : MODE_DESCRIPTIONS[mode],
            disabled: isDisabled,
          };
        })}
        onChange={({ detail }) => onChange(detail.value as ThreatProtectionMode)}
      />
    </FormField>
  );
}

function EnforcementForm({ pool }: { pool: UserPoolDetail }) {
  const opened: ThreatProtectionModes = pool.threatProtection;
  const [standardAuthMode, setStandardAuthMode] = useState(opened.standardAuthMode);
  const [chosenCustomMode, setChosenCustomMode] = useState(opened.customAuthMode);
  // Cognito stores this when a request turns on the standard mode and names no custom one
  const isCustomTurnedOn = chosenCustomMode === 'OFF' && standardAuthMode !== 'OFF';
  const customAuthMode = isCustomTurnedOn ? CUSTOM_MODE_OF_COGNITO : chosenCustomMode;
  const returnPath = cognitoPaths.section(pool.id, 'threatProtection');
  const { submit, isSaving, failure } = useSettingsSave(securityApi.setModes, {
    poolId: pool.id,
    returnPath,
    successMessage: `Enforcement mode for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the enforcement mode',
  });
  return (
    <SettingsForm
      title="Edit enforcement mode"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={() =>
        submit(changesSince(opened, { standardAuthMode, customAuthMode: chosenCustomMode }))
      }
    >
      <Container header={<Header variant="h2">Enforcement mode</Header>}>
        <SpaceBetween size="l">
          <ModeField
            label="Standard authentication"
            description="Sign-in with a password or another method that Cognito offers."
            value={standardAuthMode}
            onChange={setStandardAuthMode}
          />
          <ModeField
            label="Custom authentication"
            description="Sign-in with the custom authentication Lambda triggers."
            value={customAuthMode}
            offDisabledReason={customOffDisabledReason(opened.customAuthMode, standardAuthMode)}
            onChange={setChosenCustomMode}
          />
          {opened.customAuthMode === 'OFF' && customAuthMode !== 'OFF' && (
            <Alert
              type="warning"
              header="Threat protection for custom authentication can't be turned off again"
            >
              {isCustomTurnedOn &&
                'Threat protection for standard authentication turns it on for custom authentication too. '}
              This save sets custom authentication to {ENFORCEMENT_LABELS[customAuthMode]}. You can
              change the mode later, but not back to {ENFORCEMENT_LABELS.OFF}.
            </Alert>
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditEnforcementPage() {
  const { poolId = '' } = useParams();
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => <EnforcementForm pool={pool} />}
    </OpenedPoolSettings>
  );
}
