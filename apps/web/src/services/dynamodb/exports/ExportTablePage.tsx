import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { DateTimeField } from '../../../components/DateTimeField';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { S3LocationField } from '../../../components/S3LocationField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { TableSelect } from '../components/TableSelect';
import { dynamodbPaths, readTableParam } from '../dynamodb-paths';
import { useTable } from '../dynamodb-queries';
import type { ExportFormat, ExportType, ExportViewType } from '../dynamodb-types';
import { idFromArn } from '../s3-uri';
import {
  createExportDraft,
  hasExportDraftErrors,
  toExportInput,
  validateExportDraft,
  type ExportDraft,
  type ExportKeyType,
  type ExportTimeMode,
} from './export-form';
import { useExportTable } from './exports-queries';

const UTC_CONSTRAINT = 'In UTC.';

/** Built without a capture: exports a table with point-in-time recovery to S3. */
export function ExportTablePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const exportTable = useExportTable();
  const initialTable = readTableParam(searchParams);
  const [draft, setDraft] = useState<ExportDraft>(() => createExportDraft(initialTable));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const source = useTable(draft.tableName);
  const pitr = source.data?.pointInTimeRecovery;
  const isPitrOn = pitr ? pitr.enabled : null;
  const sourceError =
    draft.tableName && source.error
      ? `The table ${draft.tableName} couldn't be loaded.`
      : undefined;
  const validationErrors = hasSubmitted ? validateExportDraft(draft, isPitrOn) : {};
  const errors = { ...validationErrors, tableName: validationErrors.tableName ?? sourceError };
  const returnPath = initialTable
    ? dynamodbPaths.table(initialTable, 'exports')
    : dynamodbPaths.exports;

  function change(changes: Partial<ExportDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasExportDraftErrors(validateExportDraft(draft, isPitrOn)) || isPitrOn === null) {
      return;
    }
    exportTable.mutate(toExportInput(draft), {
      onSuccess: (created) => {
        notify({
          type: 'success',
          content: `Exporting ${draft.tableName} to S3. Export ID: ${idFromArn(created.arn)}.`,
        });
        navigate(returnPath);
      },
      onError: (error) => reportError(error, `Failed to export ${draft.tableName}`),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Export a copy of a table's data to an S3 bucket. The export doesn't use the table's read capacity."
          >
            Export table to Amazon S3
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Export"
            isSubmitting={exportTable.isPending}
            onCancel={() => navigate(returnPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Source and destination</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Source table"
                description="The table needs point-in-time recovery."
                errorText={errors.tableName}
              >
                <TableSelect
                  value={draft.tableName}
                  ariaLabel="Source table"
                  invalid={errors.tableName !== undefined}
                  onChange={(tableName) => change({ tableName })}
                />
              </FormField>
              <FormField
                label="Destination S3 bucket"
                description="The bucket and an optional prefix for the exported files."
                constraintText="For example s3://bucket/prefix/."
                errorText={errors.s3Uri}
              >
                <S3LocationField
                  serviceId="dynamodb"
                  value={draft.s3Uri}
                  ariaLabel="Destination S3 bucket"
                  placeholder="s3://bucket/prefix/"
                  invalid={errors.s3Uri !== undefined}
                  onChange={(s3Uri) => change({ s3Uri })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Export settings" />}>
                Export settings
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField label="Export type">
                <Tiles
                  ariaLabel="Export type"
                  value={draft.type}
                  onChange={({ detail }) => change({ type: detail.value as ExportType })}
                  items={[
                    {
                      value: 'FULL_EXPORT',
                      label: 'Full export',
                      description: 'The whole table as it was at a point in time.',
                    },
                    {
                      value: 'INCREMENTAL_EXPORT',
                      label: 'Incremental export',
                      description:
                        'The items that changed during a period of 15 minutes to 24 hours.',
                    },
                  ]}
                />
              </FormField>
              {draft.type === 'FULL_EXPORT' ? (
                <SpaceBetween size="l">
                  <FormField
                    label="Export from a specific point in time"
                    description={
                      pitr?.enabled
                        ? `Earliest: ${formatDateTime(pitr.earliestRestorableTime)}. Latest: ${formatDateTime(pitr.latestRestorableTime)}.`
                        : undefined
                    }
                  >
                    <RadioGroup
                      ariaLabel="Export from a specific point in time"
                      value={draft.timeMode}
                      onChange={({ detail }) =>
                        change({ timeMode: detail.value as ExportTimeMode })
                      }
                      items={[
                        { value: 'current', label: 'Current time' },
                        { value: 'specific', label: 'Specify date and time' },
                      ]}
                    />
                  </FormField>
                  {draft.timeMode === 'specific' && (
                    <DateTimeField
                      label="Export time"
                      value={draft.exportTime}
                      constraintText={UTC_CONSTRAINT}
                      errorText={errors.exportTime}
                      onChange={(exportTime) => change({ exportTime })}
                    />
                  )}
                </SpaceBetween>
              ) : (
                <SpaceBetween size="l">
                  <DateTimeField
                    label="Export period start"
                    value={draft.fromTime}
                    constraintText={UTC_CONSTRAINT}
                    errorText={errors.fromTime}
                    onChange={(fromTime) => change({ fromTime })}
                  />
                  <DateTimeField
                    label="Export period end"
                    value={draft.toTime}
                    constraintText={UTC_CONSTRAINT}
                    errorText={errors.toTime}
                    onChange={(toTime) => change({ toTime })}
                  />
                  <FormField label="Exported view type">
                    <RadioGroup
                      ariaLabel="Exported view type"
                      value={draft.viewType}
                      onChange={({ detail }) =>
                        change({ viewType: detail.value as ExportViewType })
                      }
                      items={[
                        {
                          value: 'NEW_AND_OLD_IMAGES',
                          label: 'New and old images',
                          description: 'Each changed item as it was before and after the change.',
                        },
                        {
                          value: 'NEW_IMAGE',
                          label: 'New images',
                          description: 'Each changed item as it was after the change.',
                        },
                      ]}
                    />
                  </FormField>
                </SpaceBetween>
              )}
              <FormField label="Output format">
                <RadioGroup
                  ariaLabel="Output format"
                  value={draft.format}
                  onChange={({ detail }) => change({ format: detail.value as ExportFormat })}
                  items={[
                    { value: 'DYNAMODB_JSON', label: 'DynamoDB JSON' },
                    { value: 'ION', label: 'Amazon Ion' },
                  ]}
                />
              </FormField>
              <FormField label="Encryption key type">
                <RadioGroup
                  ariaLabel="Encryption key type"
                  value={draft.keyType}
                  onChange={({ detail }) => change({ keyType: detail.value as ExportKeyType })}
                  items={[
                    { value: 'AES256', label: 'Amazon S3 key (SSE-S3)' },
                    { value: 'KMS', label: 'AWS KMS key (SSE-KMS)' },
                  ]}
                />
              </FormField>
              {draft.keyType === 'KMS' && (
                <KmsKeyField
                  value={draft.kmsKeyId}
                  errorText={errors.kmsKeyId}
                  onChange={(kmsKeyId) => change({ kmsKeyId })}
                />
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
