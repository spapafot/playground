import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { S3LocationField } from '../../../components/S3LocationField';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { TableSelect } from '../components/TableSelect';
import { dynamodbPaths, readTableParam } from '../dynamodb-paths';
import type { BulkOutputType, CompressionType } from '../dynamodb-types';
import { idFromArn } from '../s3-uri';
import { useStartBulkPut } from './bulk-operations-queries';
import {
  createBulkPutDraft,
  hasBulkPutErrors,
  MIN_WRITE_REQUEST_UNITS,
  toBulkPutInput,
  validateBulkPut,
  type BulkPutDraft,
} from './bulk-put-form';

const COMPRESSION_OPTIONS = [
  { value: 'NONE', label: 'No compression' },
  { value: 'GZIP', label: 'GZIP' },
  { value: 'ZSTD', label: 'ZSTD' },
];

const OUTPUT_TYPES: { value: BulkOutputType; label: string }[] = [
  { value: 'ERROR', label: 'Items that failed with an error' },
  { value: 'CONDITION_CHECK_FAILURE', label: 'Items that failed a condition check' },
];

/** Built without a capture: starts a bulk put of S3 items into an existing table. */
export function StartBulkPutPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const startBulkPut = useStartBulkPut();
  const [draft, setDraft] = useState<BulkPutDraft>(() =>
    createBulkPutDraft(readTableParam(searchParams)),
  );
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = hasSubmitted ? validateBulkPut(draft) : {};

  function change(changes: Partial<BulkPutDraft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function toggleOutputType(type: BulkOutputType, checked: boolean): void {
    change({
      outputTypes: checked
        ? [...draft.outputTypes, type]
        : draft.outputTypes.filter((current) => current !== type),
    });
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBulkPutErrors(validateBulkPut(draft))) {
      return;
    }
    startBulkPut.mutate(toBulkPutInput(draft), {
      onSuccess: (operation) => {
        notify({
          type: 'success',
          content: `Putting items into ${draft.tableName}. Operation ID: ${idFromArn(operation.arn)}.`,
        });
        navigate(dynamodbPaths.bulkOperations);
      },
      onError: (error) =>
        reportError(error, `Failed to start the bulk put into ${draft.tableName}`),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            description="Write the items of DynamoDB JSON or Amazon Ion files in S3 into an existing table. Items with the same key are replaced."
          >
            Start bulk put
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Start bulk put"
            isSubmitting={startBulkPut.isPending}
            onCancel={() => navigate(dynamodbPaths.bulkOperations)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Bulk put items" />}>
                Source and destination
              </Header>
            }
          >
            <SpaceBetween size="l">
              <FormField
                label="Source S3 URL"
                constraintText="For example s3://bucket/prefix/."
                errorText={errors.inputUri}
              >
                <S3LocationField
                  serviceId="dynamodb"
                  value={draft.inputUri}
                  ariaLabel="Source S3 URL"
                  placeholder="s3://bucket/prefix/"
                  invalid={errors.inputUri !== undefined}
                  onChange={(inputUri) => change({ inputUri })}
                />
              </FormField>
              <FormField label="Input file format">
                <RadioGroup
                  ariaLabel="Input file format"
                  value={draft.inputFormat}
                  onChange={({ detail }) =>
                    change({ inputFormat: detail.value as BulkPutDraft['inputFormat'] })
                  }
                  items={[
                    { value: 'DYNAMODB_JSON', label: 'DynamoDB JSON' },
                    { value: 'ION', label: 'Amazon Ion' },
                  ]}
                />
              </FormField>
              <FormField label="Input file compression">
                <Select
                  ariaLabel="Input file compression"
                  selectedOption={
                    COMPRESSION_OPTIONS.find((option) => option.value === draft.compression) ?? null
                  }
                  options={COMPRESSION_OPTIONS}
                  onChange={({ detail }) =>
                    change({ compression: detail.selectedOption.value as CompressionType })
                  }
                />
              </FormField>
              <FormField label="Destination table" errorText={errors.tableName}>
                <TableSelect
                  value={draft.tableName}
                  ariaLabel="Destination table"
                  invalid={errors.tableName !== undefined}
                  onChange={(tableName) => change({ tableName })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Report</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Report S3 URL"
                description="DynamoDB writes the report of the operation here."
                constraintText="For example s3://bucket/prefix/."
                errorText={errors.outputUri}
              >
                <S3LocationField
                  serviceId="dynamodb"
                  value={draft.outputUri}
                  ariaLabel="Report S3 URL"
                  placeholder="s3://bucket/prefix/"
                  invalid={errors.outputUri !== undefined}
                  onChange={(outputUri) => change({ outputUri })}
                />
              </FormField>
              <FormField label="Reported records" errorText={errors.outputTypes}>
                <SpaceBetween size="xxs">
                  {OUTPUT_TYPES.map((type) => (
                    <Checkbox
                      key={type.value}
                      checked={draft.outputTypes.includes(type.value)}
                      onChange={({ detail }) => toggleOutputType(type.value, detail.checked)}
                    >
                      {type.label}
                    </Checkbox>
                  ))}
                </SpaceBetween>
              </FormField>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Performance</Header>}>
            <SpaceBetween size="l">
              <FormField label="Performance tier">
                <RadioGroup
                  ariaLabel="Performance tier"
                  value={draft.performanceTier}
                  onChange={({ detail }) =>
                    change({ performanceTier: detail.value as BulkPutDraft['performanceTier'] })
                  }
                  items={[
                    { value: 'STANDARD', label: 'Standard' },
                    {
                      value: 'ACCELERATED',
                      label: 'Accelerated',
                      description: 'Writes faster, at a higher cost.',
                    },
                  ]}
                />
              </FormField>
              <FormField
                label="Maximum write request units - optional"
                description="Limits how fast the operation writes. Leave empty for no limit."
                constraintText={`At least ${MIN_WRITE_REQUEST_UNITS}.`}
                errorText={errors.maxWriteRequestUnits}
              >
                <Input
                  type="number"
                  inputMode="numeric"
                  value={draft.maxWriteRequestUnits}
                  ariaLabel="Maximum write request units"
                  onChange={({ detail }) => change({ maxWriteRequestUnits: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
