import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { S3LocationField } from '../../../components/S3LocationField';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditSettingPage } from '../components/EditSettingPage';
import { SettingForm } from '../components/SettingForm';
import { s3Paths } from '../s3-paths';
import { useBucketProperties } from '../s3-queries';
import type { AccessLogging } from '../s3-types';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import {
  formatLoggingDestination,
  LOG_DATE_SOURCES,
  parseLoggingDestination,
  PARTITIONED_KEY_FORMAT,
  SIMPLE_KEY_FORMAT,
} from './access-logging-draft';
import { propertiesApi } from './properties-api';
import { ACCESS_LOGGING_DESCRIPTION } from './property-descriptions';

type KeyFormat = AccessLogging['keyFormat'];

const DISABLE_VALUE = 'disable';
const ENABLE_VALUE = 'enable';
const PARTITIONED_VALUE = 'partitioned';
const TITLE = 'Server access logging';

function AccessLoggingForm({
  bucketName,
  current,
  reload,
}: {
  bucketName: string;
  current: AccessLogging | null;
  reload: () => Promise<AccessLogging | null | undefined>;
}) {
  const [isEnabled, setIsEnabled] = useState(current !== null);
  const [destination, setDestination] = useState(current ? formatLoggingDestination(current) : '');
  const [keyFormat, setKeyFormat] = useState<KeyFormat>(current?.keyFormat ?? 'simple');
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'properties');
  const { save, isSaving, errorText, hasChanged } = useSaveLoadedSetting<
    AccessLogging | null,
    AccessLogging | null
  >({
    bucketName,
    openedWith: current,
    openedInput: current,
    reload,
    save: (input, loaded) => propertiesApi.putAccessLogging(bucketName, input, loaded),
    successText: 'Successfully edited server access logging.',
    returnPath,
  });
  const parsedDestination = parseLoggingDestination(destination);

  function submit(): void {
    setShowErrors(true);
    if (!isEnabled) {
      save(null);
    } else if (parsedDestination) {
      save({ ...parsedDestination, keyFormat });
    }
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      isSaving={isSaving}
      errorText={errorText}
      notice={hasChanged && <ChangedSettingAlert setting={TITLE} />}
      onSave={submit}
    >
      <Container
        header={
          <Header variant="h2" description={ACCESS_LOGGING_DESCRIPTION}>
            {TITLE}
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label={TITLE}
            description="The emulator keeps these settings but writes no log objects."
          >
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
              <FormField
                label="Destination"
                description="Specify a bucket in this Region, with a prefix if you want one."
                constraintText="Format: s3://bucket/prefix"
                errorText={
                  showErrors && !parsedDestination
                    ? 'Enter a destination such as s3://my-logs/access/.'
                    : undefined
                }
                stretch
              >
                <S3LocationField
                  serviceId="s3"
                  value={destination}
                  onChange={setDestination}
                  ariaLabel="Destination"
                />
              </FormField>
              <FormField label="Log object key format">
                <RadioGroup
                  value={keyFormat === 'simple' ? 'simple' : PARTITIONED_VALUE}
                  items={[
                    { value: 'simple', label: SIMPLE_KEY_FORMAT },
                    {
                      value: PARTITIONED_VALUE,
                      label: PARTITIONED_KEY_FORMAT,
                      description: 'To speed up analytics and query applications, use this format.',
                    },
                  ]}
                  onChange={({ detail }) =>
                    setKeyFormat(detail.value === 'simple' ? 'simple' : 'event-time')
                  }
                />
              </FormField>
              {keyFormat !== 'simple' && (
                <FormField label="Source of date used in log object key format">
                  <RadioGroup
                    value={keyFormat}
                    items={Object.entries(LOG_DATE_SOURCES).map(([value, label]) => ({
                      value,
                      label,
                    }))}
                    onChange={({ detail }) => setKeyFormat(detail.value as KeyFormat)}
                  />
                </FormField>
              )}
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function EditAccessLoggingPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditSettingPage
      title="Edit server access logging"
      infoTopic={TITLE}
      query={useBucketProperties(bucketName)}
      resourceLabel="bucket properties"
      selectSection={(properties) => properties.accessLogging}
    >
      {(logging, { reload }) => (
        <AccessLoggingForm bucketName={bucketName} current={logging} reload={reload} />
      )}
    </EditSettingPage>
  );
}
