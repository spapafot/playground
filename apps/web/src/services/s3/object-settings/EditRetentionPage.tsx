import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import DatePicker from '@cloudscape-design/components/date-picker';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { DATE_LOCALE } from '../../../utils/date-locale';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { SettingForm } from '../components/SettingForm';
import { objectActionsApi } from '../object-actions/object-actions-api';
import { RETENTION_DESCRIPTION, RETENTION_MODES } from '../object-lock-retention';
import { s3Paths } from '../s3-paths';
import type { ObjectRef, ObjectRetention, RetentionMode } from '../s3-types';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { ObjectSettingPage } from './ObjectSettingPage';

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';
const LAST_HOUR = 23;
const LAST_MINUTE = 59;
const LAST_SECOND = 59;

/**
 * Retention is edited by day and ends when that day does where the user is, so the page shows
 * the day that was picked.
 */
function toRetainUntil(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number);
  return new Date(year, month - 1, day, LAST_HOUR, LAST_MINUTE, LAST_SECOND).toISOString();
}

/** "2027-01-15", the local day of a stored date, as the date picker takes it. */
function toPickerDate(isoDate: string): string {
  const date = new Date(isoDate);
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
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
  reload: () => Promise<ObjectRetention | null | undefined>;
}

function RetentionForm({ bucketName, object, current, reload }: RetentionFormProps) {
  const [isEnabled, setIsEnabled] = useState(current !== null);
  const [mode, setMode] = useState<RetentionMode>(current?.mode ?? 'GOVERNANCE');
  const [date, setDate] = useState(current ? toPickerDate(current.retainUntil) : '');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const returnPath = s3Paths.object(bucketName, object);
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    ObjectRetention | null,
    ObjectRetention | null
  >({
    bucketName,
    openedWith: current,
    openedInput: current,
    reload,
    save: (retention, stored) =>
      objectActionsApi.putRetention(bucketName, object, {
        retention,
        bypassGovernance: stored?.mode === 'GOVERNANCE',
        loaded: stored,
      }),
    successText: 'Successfully edited retention.',
    returnPath,
  });
  const dateError = getDateError(date);

  /** A day that was not changed keeps the time that is stored with it. */
  function getRetainUntil(): string {
    const isSameDay = current !== null && date === toPickerDate(current.retainUntil);
    return isSameDay ? current.retainUntil : toRetainUntil(date);
  }

  function submit(): void {
    setIsSubmitted(true);
    if (!isEnabled) save(null);
    else if (!dateError) save({ mode, retainUntil: getRetainUntil() });
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && <ChangedSettingAlert setting="The retention" isDeleted={loaded === null} />
      }
      onSave={submit}
    >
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
                  locale={DATE_LOCALE}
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
      {(bucketName, object, { retention }, reload) => (
        <RetentionForm
          bucketName={bucketName}
          object={object}
          current={retention}
          reload={async () => (await reload())?.retention}
        />
      )}
    </ObjectSettingPage>
  );
}
