import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { S3LocationField } from '../../../components/S3LocationField';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { EditConfigurationPage } from '../components/EditConfigurationPage';
import { SettingForm } from '../components/SettingForm';
import {
  getObjectFilterError,
  MATCH_ALL_OBJECTS,
  toObjectFilter,
  toObjectFilterDraft,
} from '../filters/object-filter';
import { ObjectFilterFields } from '../filters/ObjectFilterFields';
import {
  CONFIGURATION_NAME_CONSTRAINT,
  getConfigurationNameError,
} from '../s3-configuration-names';
import { buildS3Uri } from '../s3-format';
import { s3Paths } from '../s3-paths';
import { parseS3Uri } from '../s3-uri';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveLoadedSetting } from '../use-save-bucket-setting';
import { type AnalyticsConfiguration, metricsApi, useBucketMetrics } from './metrics-api';

const ENABLE_VALUE = 'enable';
const DISABLE_VALUE = 'disable';

interface AnalyticsFormProps {
  current: AnalyticsConfiguration | undefined;
  existingNames: string[];
  reload: () => Promise<AnalyticsConfiguration | null | undefined>;
}

function AnalyticsForm({ current, existingNames, reload }: AnalyticsFormProps) {
  const { bucketName } = useBucketLocation();
  const isNew = current === undefined;
  const [name, setName] = useState(current?.name ?? '');
  const [filter, setFilter] = useState(
    current ? toObjectFilterDraft(current.filter) : MATCH_ALL_OBJECTS,
  );
  const [isExporting, setIsExporting] = useState(Boolean(current?.export));
  const [destination, setDestination] = useState(
    current?.export ? buildS3Uri(current.export.bucket, current.export.prefix) : '',
  );
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'metrics');
  const { save, isSaving, errorText, loaded, hasChanged } = useSaveLoadedSetting<
    AnalyticsConfiguration,
    AnalyticsConfiguration | null
  >({
    bucketName,
    openedWith: current ?? null,
    openedInput: current,
    reload,
    save: (input, stored) => metricsApi.putAnalytics(bucketName, input, stored),
    successText: `Successfully ${isNew ? 'created' : 'edited'} analytics configuration "${name.trim()}".`,
    returnPath,
  });
  const nameError = getConfigurationNameError(name.trim(), isNew ? existingNames : []);
  const parsedDestination = parseS3Uri(destination);

  function submit(): void {
    setShowErrors(true);
    const isExportValid = !isExporting || parsedDestination !== null;
    if (nameError || getObjectFilterError(filter) || !isExportValid) return;
    save({
      name: name.trim(),
      filter: toObjectFilter(filter),
      export: isExporting ? parsedDestination : null,
    });
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel={isNew ? 'Create configuration' : undefined}
      isSaving={isSaving}
      errorText={errorText}
      notice={
        hasChanged && (
          <ChangedSettingAlert setting="The analytics configuration" isDeleted={loaded === null} />
        )
      }
      onSave={submit}
    >
      <Container>
        <SpaceBetween size="l">
          <FormField
            label="Configuration name"
            constraintText={CONFIGURATION_NAME_CONSTRAINT}
            errorText={showErrors ? nameError : undefined}
          >
            <Input
              value={name}
              disabled={!isNew}
              placeholder="Enter configuration name"
              onChange={({ detail }) => setName(detail.value)}
            />
          </FormField>
          <ObjectFilterFields
            label="Configuration scope"
            itemLabel="configuration"
            value={filter}
            onChange={setFilter}
            showErrors={showErrors}
          />
          <FormField
            label="Export CSV"
            description="Choose whether to export the analysis as a CSV file every day."
          >
            <RadioGroup
              value={isExporting ? ENABLE_VALUE : DISABLE_VALUE}
              items={[
                { value: DISABLE_VALUE, label: 'Disable' },
                { value: ENABLE_VALUE, label: 'Enable' },
              ]}
              onChange={({ detail }) => setIsExporting(detail.value === ENABLE_VALUE)}
            />
          </FormField>
          {isExporting && (
            <FormField
              label="Destination"
              description="Specify a bucket in this Region, with a prefix if you want one."
              constraintText="Format: s3://bucket/prefix"
              errorText={
                showErrors && !parsedDestination
                  ? 'Enter a destination such as s3://my-reports/analysis.'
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
          )}
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function AnalyticsConfigurationPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditConfigurationPage
      itemLabel="analytics configuration"
      infoTopic="Storage Class Analysis"
      query={useBucketMetrics(bucketName)}
      resourceLabel="analytics configurations"
      selectSection={({ analyticsConfigurations }) => analyticsConfigurations}
      getName={(item) => item.name}
      tabId="metrics"
    >
      {(item, existing, reload) => (
        <AnalyticsForm
          current={item}
          existingNames={existing.map(({ name }) => name)}
          reload={reload}
        />
      )}
    </EditConfigurationPage>
  );
}
