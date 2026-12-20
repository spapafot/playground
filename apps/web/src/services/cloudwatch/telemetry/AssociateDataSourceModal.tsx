import Autosuggest from '@cloudscape-design/components/autosuggest';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { useLogDataSources } from '../logs/log-group/settings/log-settings-queries';
import {
  dataSourceNameSuggestions,
  dataSourceTypeSuggestions,
  toAssociateDataSourceInput,
  validateDataSource,
  type DataSourceFormValues,
} from './s3-table-data-source-form';
import { useAssociateS3TableIntegrationSource } from './telemetry-queries';
import type { S3TableIntegrationDataSource } from './telemetry-types';

interface AssociateDataSourceModalProps {
  integrationArn: string;
  /** The integration's data sources, to refuse one that is already associated. */
  associated: readonly S3TableIntegrationDataSource[];
  onDismiss: () => void;
}

function toOptions(values: string[]) {
  return values.map((value) => ({ value }));
}

/** Built without a capture: the console's "Associate data source" on Manage S3 Table Integration. */
export function AssociateDataSourceModal({
  integrationArn,
  associated,
  onDismiss,
}: AssociateDataSourceModalProps) {
  const associate = useAssociateS3TableIntegrationSource(integrationArn);
  const accountSources = useLogDataSources();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [values, setValues] = useState<DataSourceFormValues>({ name: '', type: '' });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateDataSource(values, associated) : {};
  const known = accountSources.data ?? [];

  function save(): void {
    setHasSubmitted(true);
    const found = validateDataSource(values, associated);
    if (found.name !== undefined || found.type !== undefined) return;
    const input = toAssociateDataSourceInput(values);
    associate.mutate(input, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Data source ${input.name} (${input.type}) was associated with the S3 table integration.`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to associate data source'),
    });
  }

  return (
    <Modal
      visible
      header="Associate data source"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={associate.isPending} onClick={save}>
              Associate data source
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      <SpaceBetween size="l">
        <Box variant="p">
          CloudWatch Logs delivers the log events of this data source to the integration&apos;s
          tables. Only log events received after you associate it are delivered.
        </Box>
        <FormField
          label="Data source name"
          description="Choose a data source your log groups receive logs from, or enter its name."
          constraintText="Letters, numbers and underscores, such as amazon_vpc."
          errorText={errors.name}
        >
          <Autosuggest
            value={values.name}
            options={toOptions(dataSourceNameSuggestions(known))}
            enteredTextLabel={(value) => `Use: "${value}"`}
            placeholder="amazon_vpc"
            statusType={accountSources.isLoading ? 'loading' : 'finished'}
            loadingText="Loading data sources"
            onChange={({ detail }) => setValues({ ...values, name: detail.value })}
          />
        </FormField>
        <FormField
          label="Data source type"
          constraintText="Lowercase letters, numbers and underscores, such as flow."
          errorText={errors.type}
        >
          <Autosuggest
            value={values.type}
            options={toOptions(dataSourceTypeSuggestions(known, values.name))}
            enteredTextLabel={(value) => `Use: "${value}"`}
            placeholder="flow"
            statusType={accountSources.isLoading ? 'loading' : 'finished'}
            loadingText="Loading data sources"
            onChange={({ detail }) => setValues({ ...values, type: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Modal>
  );
}
