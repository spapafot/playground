import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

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
import { s3Paths } from '../s3-paths';
import { useBucketLocation } from '../use-bucket-location';
import { useSaveBucketSetting } from '../use-save-bucket-setting';
import { metricsApi, type MetricsFilter, useBucketMetrics } from './metrics-api';

interface MetricsFilterFormProps {
  current: MetricsFilter | undefined;
  existingNames: string[];
}

function MetricsFilterForm({ current, existingNames }: MetricsFilterFormProps) {
  const { bucketName } = useBucketLocation();
  const isNew = current === undefined;
  const [name, setName] = useState(current?.name ?? '');
  const [filter, setFilter] = useState(
    current ? toObjectFilterDraft(current.filter) : MATCH_ALL_OBJECTS,
  );
  const [showErrors, setShowErrors] = useState(false);
  const returnPath = s3Paths.bucketTab(bucketName, 'metrics');
  const { save, isSaving, errorText } = useSaveBucketSetting<MetricsFilter>({
    bucketName,
    save: (input) => metricsApi.putFilter(bucketName, input),
    successText: `Successfully ${isNew ? 'created' : 'edited'} filter "${name.trim()}".`,
    returnPath,
  });
  const nameError = getConfigurationNameError(name.trim(), isNew ? existingNames : []);

  function submit(): void {
    setShowErrors(true);
    if (!nameError && !getObjectFilterError(filter)) {
      save({ name: name.trim(), filter: toObjectFilter(filter) });
    }
  }

  return (
    <SettingForm
      cancelPath={returnPath}
      submitLabel={isNew ? 'Create filter' : undefined}
      isSaving={isSaving}
      errorText={errorText}
      onSave={submit}
    >
      <Container>
        <SpaceBetween size="l">
          <FormField
            label="Filter name"
            constraintText={CONFIGURATION_NAME_CONSTRAINT}
            errorText={showErrors ? nameError : undefined}
          >
            <Input
              value={name}
              disabled={!isNew}
              placeholder="Enter filter name"
              onChange={({ detail }) => setName(detail.value)}
            />
          </FormField>
          <ObjectFilterFields
            label="Choose a filter scope"
            itemLabel="filter"
            value={filter}
            onChange={setFilter}
            showErrors={showErrors}
          />
        </SpaceBetween>
      </Container>
    </SettingForm>
  );
}

export function MetricsFilterPage() {
  const { bucketName } = useBucketLocation();
  return (
    <EditConfigurationPage
      itemLabel="filter"
      infoTopic="Request metrics filters"
      query={useBucketMetrics(bucketName)}
      resourceLabel="filters"
      selectSection={({ metricsFilters }) => metricsFilters}
      getName={(item) => item.name}
      tabId="metrics"
    >
      {(item, existing) => (
        <MetricsFilterForm current={item} existingNames={existing.map(({ name }) => name)} />
      )}
    </EditConfigurationPage>
  );
}
