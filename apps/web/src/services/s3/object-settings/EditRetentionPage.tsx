import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import DatePicker from '@cloudscape-design/components/date-picker';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { SettingForm } from '../components/SettingForm';
import { objectActionsApi } from '../object-actions/object-actions-api';
import { RETENTION_DESCRIPTION, RETENTION_MODES } from '../object-lock-retention';
import { s3Paths } from '../s3-paths';
import type { ObjectRef, ObjectRetention, RetentionMode } from '../s3-types';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { ObjectSettingPage } from './ObjectSettingPage';

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';
const ISO_DATE_LENGTH = 'YYYY-MM-DD'.length;

/** Retention is edited by day and ends when that day does, in UTC. */
function toRetainUntil(date: string): string {
  return `${date}T23:59:59.000Z`;
}

function getDateError(date: string): string | undefined {
  if (!date) return 'Choose a date.';
  const isPast = Date.parse(toRetainUntil(date)) <= Date.now();
  return isPast ? 'The retain until date must be in the future.' : undefined;
}

interface RetentionFormProps {
  bucketName: string;
  object: ObjectRef;
  current: ObjectRetention | null;
}

function RetentionForm({ bucketName, object, current }: RetentionFormProps) {
  const [isEnabled, setIsEnabled] = useState(current !== null);
  const [mode, setMode] = useState<RetentionMode>(current?.mode ?? 'GOVERNANCE');
  const [date, setDate] = useState(current?.retainUntil.slice(0, ISO_DATE_LENGTH) ?? '');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const returnPath = s3Paths.object(bucketName, object);
  const { save, isSaving, errorText } = useSaveBucketSetting<ObjectRetention | null>({
    bucketName,
    save: (retention) =>
      objectActionsApi.putRetention(bucketName, object, {
        retention,
        bypassGovernance: current?.mode === 'GOVERNANCE',
      }),
    successText: 'Successfully edited retention.',
    returnPath,
  });
  const dateError = getDateError(date);

  function submit(): void {
    setIsSubmitted(true);
    if (!isEnabled) save(null);
    else if (!dateError) save({ mode, retainUntil: toRetainUntil(date) });
  }

  return (
    <SettingForm cancelPath={returnPath} isSaving={isSaving} errorText={errorText} onSave={submit}>
      {current?.mode === 'COMPLIANCE' && (
        <Alert type="info">
          A compliance mode retention can be extended, but not shortened or removed.
        </Alert>
      )}
      <Container
        header={
          <Header variant="h2" description={RETENTION_DESCRIPTION}>
            Object Lock retention
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Retention">
            <RadioGroup
              value={isEnabled ? ENABLE_VALUE : DISABLE_VALUE}
              items={[
                { value: DISABLE_VALUE, label: 'Disable' },
                { value: ENABLE_VALUE, label: 'Enable' },
              ]}
              onChange={({ detail }) => setIsEnabled(detail.value === ENABLE_VALUE)}
            />
          </FormField>
          {isEnabled && (
            <SpaceBetween size="l">
              <FormField label="Retention mode">
                <RadioGroup
                  value={mode}
                  items={RETENTION_MODES}
                  onChange={({ detail }) => setMode(detail.value as RetentionMode)}
                />
              </FormField>
              <FormField
                label="Retain until date"
                constraintText="Use YYYY/MM/DD format. The retention ends when this day ends in UTC."
                errorText={isSubmitted ? dateError : undefined}
              >
                <DatePicker
                  value={date}
                  placeholder="YYYY/MM/DD"
                  openCalendarAriaLabel={() => 'Choose the retain until date'}
                  onChange={({ detail }) => setDate(detail.value)}
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EditRetentionPage() {
  return (
    <ObjectSettingPage title="Edit retention">
      {(bucketName, object, { retention }) => (
        <RetentionForm bucketName={bucketName} object={object} current={retention} />
      )}
    </ObjectSettingPage>
  );
}
