import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { InfoLink } from '../../../../components/InfoLink';
import { LambdaFunctionField } from '../../../../components/LambdaFunctionField';
import { NotFoundState } from '../../../../components/NotFoundState';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { useAddTrigger } from '../../../lambda/triggers/triggers-api';
import { dynamodbPaths } from '../../dynamodb-paths';
import type { TableDetail } from '../../dynamodb-types';
import { TableSettingsForm } from '../settings-pages/TableSettingsForm';
import { TableLoader } from '../TableLoader';

const DEFAULT_BATCH_SIZE = 100;
const MAX_BATCH_SIZE = 10_000;

export function validateBatchSize(text: string): string | undefined {
  const trimmed = text.trim();
  const size = Number(trimmed);
  return /^\d+$/.test(trimmed) && size >= 1 && size <= MAX_BATCH_SIZE
    ? undefined
    : `Enter a whole number from 1 to ${MAX_BATCH_SIZE}.`;
}

function CreateTriggerForm({ table, streamArn }: { table: TableDetail; streamArn: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const addTrigger = useAddTrigger();
  const [functionName, setFunctionName] = useState('');
  const [batchSize, setBatchSize] = useState(String(DEFAULT_BATCH_SIZE));
  const [enabled, setEnabled] = useState(true);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const functionError =
    hasSubmitted && !functionName.trim() ? 'Choose a Lambda function.' : undefined;
  const batchSizeError = hasSubmitted ? validateBatchSize(batchSize) : undefined;

  function create(): void {
    setHasSubmitted(true);
    if (!functionName.trim() || validateBatchSize(batchSize)) {
      return;
    }
    const name = functionName.trim();
    addTrigger.mutate(
      {
        functionName: name,
        trigger: {
          kind: 'mapping',
          input: {
            eventSourceArn: streamArn,
            enabled,
            startingPosition: 'LATEST',
            batchSize: Number(batchSize.trim()),
          },
        },
      },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `The trigger for ${name} was created.` });
          navigate(dynamodbPaths.table(table.name, 'exports'));
        },
        onError: (error) => reportError(error, `Failed to create the trigger for ${name}`),
      },
    );
  }

  return (
    <TableSettingsForm
      tableName={table.name}
      title="Create a trigger"
      description={`Run a Lambda function on the stream records of ${table.name}.`}
      submitLabel="Create trigger"
      returnTab="exports"
      isSubmitting={addTrigger.isPending}
      onSubmit={create}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Triggers" />}
            description="The function's execution role needs dynamodb:DescribeStream, GetRecords, GetShardIterator and ListStreams on the stream."
          >
            Trigger settings
          </Header>
        }
      >
        <SpaceBetween size="l">
          <LambdaFunctionField
            value={functionName}
            valueAs="name"
            label="Lambda function"
            errorText={functionError}
            onChange={setFunctionName}
          />
          <FormField
            label="Batch size"
            description="The most records the function receives in one invocation."
            constraintText={`From 1 to ${MAX_BATCH_SIZE}.`}
            errorText={batchSizeError}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={batchSize}
              ariaLabel="Batch size"
              onChange={({ detail }) => setBatchSize(detail.value)}
            />
          </FormField>
          <Checkbox checked={enabled} onChange={({ detail }) => setEnabled(detail.checked)}>
            Turn on trigger
          </Checkbox>
        </SpaceBetween>
      </Container>
    </TableSettingsForm>
  );
}

function CreateTriggerContent({ table }: { table: TableDetail }) {
  if (!table.stream.enabled || !table.stream.arn) {
    return (
      <NotFoundState
        title="The DynamoDB stream is off"
        message={`Turn on the DynamoDB stream of ${table.name} to create a trigger.`}
        backHref={dynamodbPaths.table(table.name, 'exports')}
        backText="Go to Exports and streams"
      />
    );
  }
  return <CreateTriggerForm table={table} streamArn={table.stream.arn} />;
}

/** Built without a capture. */
export function CreateTriggerPage() {
  return <TableLoader>{(table) => <CreateTriggerContent table={table} />}</TableLoader>;
}
