import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Table from '@cloudscape-design/components/table';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import type { ApiError } from '../../../../api/client';
import { logSettingsApi } from '../log-group/settings/log-settings-api';
import type { MetricFilterTestMatch } from '../log-group/settings/log-settings-types';
import { logsApi } from '../logs-api';
import { useLogStreams } from '../logs-queries';

const TEST_MESSAGE_ROWS = 6;
/** The newest events of a stream that "Select log data to test" copies into the box. */
const TEST_EVENT_LIMIT = 50;
const CUSTOM_LOG_DATA: SelectProps.Option = { value: '', label: 'Custom log data' };

interface DefinePatternStepProps {
  logGroupName: string;
  filterPattern: string;
  errorText?: string;
  onChange: (filterPattern: string) => void;
}

function messagesOf(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);
}

function formatExtractedValues(values: Record<string, string>): string {
  const entries = Object.entries(values);
  return entries.length > 0 ? entries.map(([key, value]) => `${key} = ${value}`).join(', ') : '-';
}

/** Step 1: the pattern, and a test of it against log event messages typed in. */
export function DefinePatternStep({
  logGroupName,
  filterPattern,
  errorText,
  onChange,
}: DefinePatternStepProps) {
  const [testMessages, setTestMessages] = useState('');
  const [testError, setTestError] = useState<string | undefined>();
  const [logData, setLogData] = useState<SelectProps.Option>(CUSTOM_LOG_DATA);
  const streams = useLogStreams(logGroupName, '');
  const streamOptions = (streams.data?.pages[0]?.logStreams ?? []).map(
    (stream): SelectProps.Option => ({ value: stream.name, label: stream.name }),
  );
  const test = useMutation<MetricFilterTestMatch[], ApiError, void>({
    mutationFn: () => logSettingsApi.testMetricFilter(filterPattern, messagesOf(testMessages)),
  });
  const loadEvents = useMutation<string[], ApiError, string>({
    mutationFn: async (logStreamName) => {
      const page = await logsApi.getLogEvents(logGroupName, logStreamName, {
        startFromHead: false,
        limit: TEST_EVENT_LIMIT,
      });
      return page.events.map((event) => event.message);
    },
    onSuccess: (messages) => setTestMessages(messages.join('\n')),
  });

  function chooseLogData(option: SelectProps.Option): void {
    setLogData(option);
    if (option.value) loadEvents.mutate(option.value);
  }

  function runTest(): void {
    if (!filterPattern.trim()) {
      setTestError('Enter a filter pattern to test.');
      return;
    }
    if (messagesOf(testMessages).length === 0) {
      setTestError('Enter at least one log event message.');
      return;
    }
    setTestError(undefined);
    test.mutate();
  }

  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Create filter pattern</Header>}>
        <FormField
          label="Filter pattern"
          description="Specify the terms or pattern to match in your log events to create metrics."
          constraintText="Leave it empty to match every log event."
          errorText={errorText}
        >
          <Input
            value={filterPattern}
            placeholder='For example, ERROR or { $.level = "error" }'
            onChange={({ detail }) => onChange(detail.value)}
          />
        </FormField>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Test the pattern against log event messages, one per line."
          >
            Test pattern
          </Header>
        }
      >
        <SpaceBetween size="m">
          <FormField
            label="Select log data to test"
            description={`Copies up to ${TEST_EVENT_LIMIT} of the newest events of a log stream of this log group.`}
            errorText={streams.error?.message ?? loadEvents.error?.message}
          >
            <Select
              selectedOption={logData}
              options={[CUSTOM_LOG_DATA, ...streamOptions]}
              statusType={streams.isPending || loadEvents.isPending ? 'loading' : 'finished'}
              loadingText="Loading log events"
              filteringType="auto"
              onChange={({ detail }) => chooseLogData(detail.selectedOption)}
            />
          </FormField>
          <FormField label="Log event messages" errorText={testError ?? test.error?.message}>
            <Textarea
              value={testMessages}
              rows={TEST_MESSAGE_ROWS}
              placeholder="One log event message per line"
              onChange={({ detail }) => setTestMessages(detail.value)}
            />
          </FormField>
          <Button loading={test.isPending} onClick={runTest}>
            Test pattern
          </Button>
          {test.data && (
            <Table
              variant="embedded"
              header={
                <Header variant="h3">
                  {`Results (${test.data.length} of ${messagesOf(testMessages).length} matched)`}
                </Header>
              }
              items={test.data}
              columnDefinitions={[
                { id: 'event', header: 'Event number', cell: (match) => match.eventNumber },
                { id: 'message', header: 'Event message', cell: (match) => match.message },
                {
                  id: 'values',
                  header: 'Extracted values',
                  cell: (match) => formatExtractedValues(match.extractedValues),
                },
              ]}
              empty={<Box textAlign="center">No log event messages match the pattern.</Box>}
            />
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
