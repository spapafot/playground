import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { validateSampleRecords } from './pipeline-test-form';
import { useTestTelemetryPipeline } from './telemetry-queries';
import type { PipelineTestResult } from './telemetry-types';

const SAMPLE_ROWS = 6;
const RECORD_FORMAT_OPTIONS: SelectProps.Option[] = [
  { value: 'STRING', label: 'Text' },
  { value: 'JSON', label: 'JSON' },
];
const SIGNAL_TYPE_OPTIONS: SelectProps.Option[] = [
  { value: 'LOG', label: 'Logs' },
  { value: 'METRIC', label: 'Metrics' },
];

interface ResultRow extends PipelineTestResult {
  index: number;
  input: string;
}

function sentence(message: string): string {
  return message === ''
    ? 'The record could not be processed.'
    : message[0]?.toUpperCase() + message.slice(1);
}

function splitRecords(text: string): string[] {
  return text.split('\n').filter((line) => line.trim() !== '');
}

interface PipelineTestPanelProps {
  /** The configuration in the editor; the test runs it without saving. */
  configuration: string;
}

/** "Test pipeline": runs sample records through the processors of the editor's configuration. */
export function PipelineTestPanel({ configuration }: PipelineTestPanelProps) {
  const testPipeline = useTestTelemetryPipeline();
  const [recordFormat, setRecordFormat] = useState('STRING');
  const [signalType, setSignalType] = useState('LOG');
  const [sampleText, setSampleText] = useState('');
  const [recordsError, setRecordsError] = useState<string | undefined>();
  const [rows, setRows] = useState<ResultRow[] | null>(null);

  function run(): void {
    const records = splitRecords(sampleText);
    const error =
      configuration.trim() === ''
        ? 'Enter the pipeline configuration before you test it.'
        : validateSampleRecords(records, recordFormat);
    setRecordsError(error);
    if (error) return;
    setRows(null);
    testPipeline.mutate(
      { configuration, recordFormat, signalType, records },
      {
        onSuccess: (results) =>
          setRows(
            results.map((result, index) => ({ ...result, index, input: records[index] ?? '' })),
          ),
      },
    );
  }

  const failedCount = rows?.filter((row) => row.error !== null).length ?? 0;

  return (
    <Container
      header={
        <Header
          variant="h2"
          description="Run sample records through the processors in the editor. Nothing is saved or delivered."
          actions={
            <Button formAction="none" loading={testPipeline.isPending} onClick={run}>
              Test pipeline
            </Button>
          }
        >
          Test pipeline
        </Header>
      }
    >
      <SpaceBetween size="l">
        <ColumnLayout columns={2}>
          <FormField label="Record format">
            <Select
              selectedOption={
                RECORD_FORMAT_OPTIONS.find((option) => option.value === recordFormat) ?? null
              }
              options={RECORD_FORMAT_OPTIONS}
              onChange={({ detail }) => setRecordFormat(detail.selectedOption.value ?? 'STRING')}
            />
          </FormField>
          <FormField label="Signal type">
            <Select
              selectedOption={
                SIGNAL_TYPE_OPTIONS.find((option) => option.value === signalType) ?? null
              }
              options={SIGNAL_TYPE_OPTIONS}
              onChange={({ detail }) => setSignalType(detail.selectedOption.value ?? 'LOG')}
            />
          </FormField>
        </ColumnLayout>
        <FormField
          label="Sample records"
          description="One record per line, up to 100. A text record reaches the processors as its message field."
          errorText={recordsError}
          stretch
        >
          <Textarea
            value={sampleText}
            rows={SAMPLE_ROWS}
            placeholder={'{"level":"info","message":"started"}'}
            onChange={({ detail }) => {
              setSampleText(detail.value);
              setRecordsError(undefined);
            }}
          />
        </FormField>
        {testPipeline.error && (
          <Alert type="error" header="The pipeline could not be tested">
            {testPipeline.error.message}
          </Alert>
        )}
        {rows && (
          <Table<ResultRow>
            variant="embedded"
            header={
              <Header
                variant="h3"
                description={
                  failedCount === 0
                    ? 'Every record was processed.'
                    : `${failedCount} of ${rows.length} ${rows.length === 1 ? 'record' : 'records'} could not be processed.`
                }
              >
                Results
              </Header>
            }
            items={rows}
            trackBy="index"
            wrapLines
            columnDefinitions={[
              { id: 'record', header: 'Record', cell: (row) => row.index + 1 },
              {
                id: 'input',
                header: 'Sample record',
                cell: (row) => <Box variant="code">{row.input}</Box>,
              },
              {
                id: 'output',
                header: 'Processed record',
                cell: (row) =>
                  row.record ? (
                    <Box variant="code">{row.record.data}</Box>
                  ) : (
                    <StatusIndicator type="error">{sentence(row.error ?? '')}</StatusIndicator>
                  ),
              },
            ]}
          />
        )}
      </SpaceBetween>
    </Container>
  );
}
