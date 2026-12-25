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
import { cognitoPaths } from '../../cognito-paths';
import type { UserPoolDetail } from '../../cognito-types';
import { GroupCheckbox } from '../../components/GroupCheckbox';
import { EditFormLoader } from '../../EditFormLoader';
import { securityApi } from '../security-api';
import { useUserActivityLogs } from '../security-queries';
import type { LogDestination, LogDestinationType } from '../security-types';
import { DESTINATION_LABELS, DESTINATION_TYPES, validateDestination } from './log-destination';
import { LogDestinationField } from './LogDestinationField';

const NO_LOG_GROUP: LogDestination = { type: 'LOG_GROUP', arn: '' };

function isSameDestination(first: LogDestination | null, second: LogDestination | null): boolean {
  return first?.type === second?.type && first?.arn === second?.arn;
}

interface LogStreamingFormProps {
  pool: UserPoolDetail;
  opened: LogDestination | null;
}

function LogStreamingForm({ pool, opened }: LogStreamingFormProps) {
  const [isActive, setIsActive] = useState(opened !== null);
  const [destination, setDestination] = useState(opened ?? NO_LOG_GROUP);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const returnPath = cognitoPaths.section(pool.id, 'logStreaming');
  const { submit, isSaving, failure } = useSettingsSave(securityApi.setUserActivityLogs, {
    poolId: pool.id,
    returnPath,
    successMessage: `User activity log export for user pool ${pool.name} updated.`,
    failureHeader: 'Failed to update the user activity log export',
  });
  const error = isActive ? validateDestination(destination) : undefined;

  function chooseType(type: LogDestinationType): void {
    setDestination(opened?.type === type ? opened : { type, arn: '' });
  }

  function onSubmit(): void {
    setHasSubmitted(true);
    const edited = isActive ? destination : null;
    const isUnchanged = isSameDestination(edited, opened);
    if (error && !isUnchanged) return;
    submit(isUnchanged ? undefined : edited);
  }

  return (
    <SettingsForm
      title="Edit user activity log export"
      cancelPath={returnPath}
      isSubmitting={isSaving}
      failure={failure}
      onSubmit={onSubmit}
    >
      <Container header={<Header variant="h2">Export user activity logs</Header>}>
        <SpaceBetween size="l">
          <FormField label="Logging status">
            <GroupCheckbox
              label="Activate user activity log export"
              checked={isActive}
              onChange={setIsActive}
            />
          </FormField>
          {isActive && (
            <FormField label="Logging destination">
              <RadioGroup
                ariaLabel="Logging destination"
                value={destination.type}
                items={DESTINATION_TYPES.map((type) => ({
                  value: type,
                  label: DESTINATION_LABELS[type],
                }))}
                onChange={({ detail }) => chooseType(detail.value as LogDestinationType)}
              />
            </FormField>
          )}
          {isActive && (
            <LogDestinationField
              destination={destination}
              errorText={hasSubmitted ? error : undefined}
              onChange={(arn) => setDestination({ ...destination, arn })}
            />
          )}
        </SpaceBetween>
      </Container>
    </SettingsForm>
  );
}

/** Built without a capture. */
export function EditLogStreamingPage() {
  const { poolId = '' } = useParams();
  const logs = useUserActivityLogs(poolId);
  return (
    <OpenedPoolSettings poolId={poolId}>
      {(pool) => (
        <EditFormLoader query={logs} resourceLabel="user activity logs">
          {({ destination }) => <LogStreamingForm pool={pool} opened={destination} />}
        </EditFormLoader>
      )}
    </OpenedPoolSettings>
  );
}
