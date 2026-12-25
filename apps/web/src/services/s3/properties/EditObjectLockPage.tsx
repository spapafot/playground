import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { RETENTION_MODES } from '../object-lock-retention';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { BucketObjectLock, DefaultRetention, RetentionMode } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { propertiesApi } from './properties-api';
import { OBJECT_LOCK_DESCRIPTION } from './property-descriptions';
import { RetentionPeriodField } from './RetentionPeriodField';

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';
const NEW_RETENTION = { mode: 'GOVERNANCE', period: '', unit: 'days' } as const;
const POSITIVE_INTEGER = /^[1-9]\d*$/;
const ENABLE_ACKNOWLEDGEMENT =
  'I acknowledge that enabling Object Lock will permanently allow objects in this bucket to be ' +
  'locked.';
const DEFAULT_RETENTION_DESCRIPTION =
  'Automatically protect new objects put into this bucket from being deleted or overwritten.';

type RetentionDraft = Omit<DefaultRetention, 'period'> & { period: string };

/** S3 refuses a default retention over 100 years, or its 36,500 days. */
const MAX_RETENTION_PERIODS: Record<RetentionDraft['unit'], number> = { days: 36_500, years: 100 };

function retentionPeriodError({ period, unit }: RetentionDraft): string | undefined {
  if (!POSITIVE_INTEGER.test(period)) return 'Enter a whole number above 0.';
  const max = MAX_RETENTION_PERIODS[unit];
  return Number(period) > max ? `Enter up to ${max.toLocaleString('en-US')} ${unit}.` : undefined;
}

function toRetentionDraft(retention: DefaultRetention | null): RetentionDraft {
  return retention ? { ...retention, period: String(retention.period) } : NEW_RETENTION;
}

interface ObjectLockFormProps {
  bucketName: string;
  current: BucketObjectLock;
  reload: () => Promise<BucketObjectLock | undefined>;
}

function ObjectLockForm({ bucketName, current, reload }: ObjectLockFormProps) {
  const [isAcknowledged, setIsAcknowledged] = useState(false);
  const [hasRetention, setHasRetention] = useState(current.defaultRetention !== null);
  const [retention, setRetention] = useState(() => toRetentionDraft(current.defaultRetention));
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    DefaultRetention | null,
    DefaultRetention | null
  >({
    bucketName,
    openedWith: current.defaultRetention,
    // Saving the same still enables Object Lock when it was off
    openedInput: current.enabled ? current.defaultRetention : undefined,
    reload: async () => (await reload())?.defaultRetention,
    save: (input, stored) => propertiesApi.putObjectLock(bucketName, input, stored),
    successText: 'Successfully edited Object Lock.',
    returnPath,
  });
  const periodError = retentionPeriodError(retention);

  function submit(): void {
    setShowErrors(true);
    if (hasRetention && periodError) return;
    save(hasRetention ? { ...retention, period: Number(retention.period) } : null);
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      isSaveDisabled={!current.enabled && !isAcknowledged}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert setting="The default retention" isDeleted={loaded === null} />
        )
      }
      onSave={submit}
    >
      <Container
        header={
          <Header variant="h2" description={OBJECT_LOCK_DESCRIPTION}>
            Object Lock
          </Header>
        }
      >
        <SpaceBetween size="l">
          {current.enabled ? (
            <FormField label="Object Lock">Enabled</FormField>
          ) : (
            <Checkbox
              checked={isAcknowledged}
              description="Object Lock can't be disabled once it is enabled."
              onChange={({ detail }) => setIsAcknowledged(detail.checked)}
            >
              {ENABLE_ACKNOWLEDGEMENT}
            </Checkbox>
          )}
          <FormField label="Default retention" description={DEFAULT_RETENTION_DESCRIPTION}>
            <RadioGroup
              value={hasRetention ? ENABLE_VALUE : DISABLE_VALUE}
              items={[
                { value: DISABLE_VALUE, label: 'Disable' },
                { value: ENABLE_VALUE, label: 'Enable' },
              ]}
              onChange={({ detail }) => setHasRetention(detail.value === ENABLE_VALUE)}
            />
          </FormField>
          {hasRetention && (
            <SpaceBetween size="l">
              <FormField label="Default retention mode">
                <RadioGroup
                  value={retention.mode}
                  items={RETENTION_MODES}
                  onChange={({ detail }) =>
                    setRetention({ ...retention, mode: detail.value as RetentionMode })
                  }
                />
              </FormField>
              <RetentionPeriodField
                period={retention.period}
                unit={retention.unit}
                errorText={showErrors ? periodError : undefined}
                onPeriodChange={(period) => setRetention({ ...retention, period })}
                onUnitChange={(unit) => setRetention({ ...retention, unit })}
              />
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EditObjectLockPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit Object Lock"
      infoTopic="Object Lock"
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={(properties) => properties.objectLock}
    >
      {(objectLock, { reload }) => (
        <ObjectLockForm bucketName={bucketName} current={objectLock} reload={reload} />
      )}
    </EditSettingPage>
  );
}
