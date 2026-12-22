import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { ApiError } from '../../../api/client';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { S3LocationField } from '../../../components/S3LocationField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { sourceLimitText } from '../dynamodb-format';
import { dynamodbPaths } from '../dynamodb-paths';
import type { CompressionType, ImportFormat } from '../dynamodb-types';
import { idFromArn } from '../s3-uri';
import { CapacitySettingsFields } from '../tables/capacity/CapacitySettingsFields';
import {
  buildCreateTableInput,
  createDefaultValues,
  hasCreateTableErrors,
  NO_CREATE_TABLE_ERRORS,
  validateCreateTable,
  type CreateTableValues,
} from '../tables/create-table/create-table-model';
import { SecondaryIndexesSection } from '../tables/create-table/SecondaryIndexesSection';
import { TableDetailsSection } from '../tables/create-table/TableDetailsSection';
import { EncryptionAtRestFields } from '../tables/encryption/EncryptionAtRestFields';
import {
  CSV_DELIMITER_OPTIONS,
  DEFAULT_IMPORT_OPTIONS,
  hasImportOptionsErrors,
  toImportInput,
  validateImportOptions,
  type CsvHeaderMode,
  type ImportOptionsDraft,
} from './import-form';
import { useImportTable } from './imports-queries';

const HTTP_CONFLICT = 409;
const IMPORT_SOURCE_LIMIT = sourceLimitText('import');

const COMPRESSION_OPTIONS = [
  { value: 'NONE', label: 'No compression' },
  { value: 'GZIP', label: 'GZIP' },
  { value: 'ZSTD', label: 'ZSTD' },
];

/** The destination table's values: imports set every setting, so the form starts customized. */
function createImportTableValues(): CreateTableValues {
  return { ...createDefaultValues(), settingsMode: 'customize' };
}

function ImportOptionsContainer({
  draft,
  errors,
  onChange,
}: {
  draft: ImportOptionsDraft;
  errors: ReturnType<typeof validateImportOptions>;
  onChange: (changes: Partial<ImportOptionsDraft>) => void;
}) {
  const isCsv = draft.format === 'CSV';
  return (
    <Container
      header={
        <Header variant="h2" info={<InfoLink topic="Import options" />}>
          Import options
        </Header>
      }
    >
      <SpaceBetween size="l">
        <FormField
          label="Source S3 URL"
          description={`The bucket and the key prefix of the files to import. ${IMPORT_SOURCE_LIMIT}`}
          constraintText="For example s3://bucket/prefix/."
          errorText={errors.s3Uri}
        >
          <S3LocationField
            serviceId="dynamodb"
            value={draft.s3Uri}
            ariaLabel="Source S3 URL"
            placeholder="s3://bucket/prefix/"
            invalid={errors.s3Uri !== undefined}
            onChange={(s3Uri) => onChange({ s3Uri })}
          />
        </FormField>
        <FormField label="Import file compression">
          <Select
            ariaLabel="Import file compression"
            selectedOption={
              COMPRESSION_OPTIONS.find((option) => option.value === draft.compression) ?? null
            }
            options={COMPRESSION_OPTIONS}
            onChange={({ detail }) =>
              onChange({ compression: detail.selectedOption.value as CompressionType })
            }
          />
        </FormField>
        <FormField label="Import file format">
          <RadioGroup
            ariaLabel="Import file format"
            value={draft.format}
            onChange={({ detail }) => onChange({ format: detail.value as ImportFormat })}
            items={[
              { value: 'DYNAMODB_JSON', label: 'DynamoDB JSON' },
              { value: 'CSV', label: 'CSV' },
            ]}
          />
        </FormField>
        {isCsv && (
          <SpaceBetween size="l">
            <FormField label="CSV header">
              <RadioGroup
                ariaLabel="CSV header"
                value={draft.csvHeaderMode}
                onChange={({ detail }) =>
                  onChange({ csvHeaderMode: detail.value as CsvHeaderMode })
                }
                items={[
                  { value: 'first-line', label: 'Use the first line of the files as the header' },
                  { value: 'custom', label: 'Customize the header' },
                ]}
              />
            </FormField>
            {draft.csvHeaderMode === 'custom' && (
              <FormField
                label="Column names"
                constraintText="Separate the names with commas."
                errorText={errors.csvHeaders}
              >
                <Input
                  value={draft.csvHeaders}
                  placeholder="pk, sk, name"
                  ariaLabel="Column names"
                  onChange={({ detail }) => onChange({ csvHeaders: detail.value })}
                />
              </FormField>
            )}
            <FormField label="CSV delimiter character">
              <Select
                ariaLabel="CSV delimiter character"
                selectedOption={
                  CSV_DELIMITER_OPTIONS.find((option) => option.value === draft.csvDelimiter) ??
                  null
                }
                options={CSV_DELIMITER_OPTIONS}
                onChange={({ detail }) =>
                  onChange({ csvDelimiter: detail.selectedOption.value ?? ',' })
                }
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture: imports files from S3 into a new table, on one page. */
export function ImportTablePage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const importTable = useImportTable();
  const [options, setOptions] = useState<ImportOptionsDraft>(DEFAULT_IMPORT_OPTIONS);
  const [values, setValues] = useState<CreateTableValues>(createImportTableValues);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  // The name DynamoDB refused as taken; the error stays on the field until the name changes
  const [takenName, setTakenName] = useState<string | null>(null);
  const optionErrors = hasSubmitted ? validateImportOptions(options) : {};
  const tableValidation = hasSubmitted ? validateCreateTable(values) : NO_CREATE_TABLE_ERRORS;
  const tableErrors =
    takenName !== null && takenName === values.name.trim() && !tableValidation.name
      ? {
          ...tableValidation,
          name: `A table named ${takenName} already exists. Enter another name.`,
        }
      : tableValidation;

  function changeValues(changes: Partial<CreateTableValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (
      hasImportOptionsErrors(validateImportOptions(options)) ||
      hasCreateTableErrors(validateCreateTable(values))
    ) {
      return;
    }
    const input = toImportInput(options, buildCreateTableInput(values));
    importTable.mutate(input, {
      onSuccess: (created) => {
        notify({
          type: 'success',
          content: `Importing into the new table ${input.table.name}. Import ID: ${idFromArn(created.arn)}.`,
        });
        navigate(dynamodbPaths.imports);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === HTTP_CONFLICT) {
          setTakenName(input.table.name);
          return;
        }
        reportError(error, `Failed to import into ${input.table.name}`);
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Import CSV or DynamoDB JSON files from S3 into a new table."
          >
            Import from S3
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Import"
            isSubmitting={importTable.isPending}
            onCancel={() => navigate(dynamodbPaths.imports)}
          />
        }
      >
        <SpaceBetween size="l">
          <ImportOptionsContainer
            draft={options}
            errors={optionErrors}
            onChange={(changes) => setOptions((current) => ({ ...current, ...changes }))}
          />
          <TableDetailsSection values={values} errors={tableErrors} onChange={changeValues} />
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Read/write capacity settings" />}>
                Read/write capacity settings
              </Header>
            }
          >
            <CapacitySettingsFields
              values={values.capacity}
              errors={tableErrors.capacity}
              onChange={(changes) =>
                setValues((current) => ({
                  ...current,
                  capacity: { ...current.capacity, ...changes },
                }))
              }
            />
          </Container>
          <SecondaryIndexesSection
            values={values}
            errorText={tableErrors.indexes}
            allowsLocalIndexes={false}
            onChange={(indexes) => changeValues({ indexes })}
          />
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Encryption at rest" />}>
                Encryption at rest
              </Header>
            }
          >
            <EncryptionAtRestFields
              draft={values.encryption}
              errorText={tableErrors.kmsKeyId}
              onChange={(encryption) => changeValues({ encryption })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
