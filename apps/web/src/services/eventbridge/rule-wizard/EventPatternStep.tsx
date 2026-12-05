import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { type ApiError, isUnsupported } from '../../../api/client';
import { JsonEditor } from '../../../components/JsonEditor';
import { useTestEventPattern } from '../eventbridge-queries';
import { parseJsonObject, type PatternErrors, type RuleWizardValues } from './rule-wizard-model';

const SAMPLE_EVENT_HEIGHT_PX = 300;
const EVENT_PATTERN_HEIGHT_PX = 220;
const INVALID_PATTERN_CODE = 'InvalidEventPatternException';

type TestResult =
  | { kind: 'matched' }
  | { kind: 'not-matched' }
  | { kind: 'failed'; header: string; message: string; unsupported: boolean };

function describeTestFailure(error: ApiError): TestResult {
  if (isUnsupported(error)) {
    return {
      kind: 'failed',
      header: 'Not supported by the emulator',
      message: error.message,
      unsupported: true,
    };
  }
  // The emulator reports a bad sample as "Parameter Event is not valid"
  const header =
    error.code === INVALID_PATTERN_CODE || !error.message.includes('Event is not valid')
      ? 'Invalid event pattern'
      : 'Invalid sample event';
  return { kind: 'failed', header, message: error.message, unsupported: false };
}

function TestResultAlert({ result }: { result: TestResult }) {
  if (result.kind === 'matched') {
    return <Alert type="success">Sample event matched the event pattern.</Alert>;
  }
  if (result.kind === 'not-matched') {
    return <Alert type="error">Sample event didn&apos;t match the event pattern.</Alert>;
  }
  return (
    <Alert type={result.unsupported ? 'info' : 'error'} header={result.header}>
      {result.message}
    </Alert>
  );
}

interface EventPatternStepProps {
  values: RuleWizardValues;
  errors: PatternErrors;
  onChange: (changes: Partial<RuleWizardValues>) => void;
}

export function EventPatternStep({ values, errors, onChange }: EventPatternStepProps) {
  const testEventPattern = useTestEventPattern();
  const [testResult, setTestResult] = useState<TestResult | null>(null);

  const pattern = parseJsonObject(values.eventPattern);
  const sampleEvent = values.sampleEvent.trim() ? parseJsonObject(values.sampleEvent) : {};
  const canTest = pattern !== undefined && sampleEvent !== undefined;

  function change(changes: Partial<RuleWizardValues>): void {
    // A result no longer describes the editors once either of them changes
    setTestResult(null);
    onChange(changes);
  }

  function runTest(): void {
    if (!canTest) return;
    setTestResult(null);
    testEventPattern.mutate(
      { eventPattern: JSON.stringify(pattern), event: sampleEvent },
      {
        onSuccess: (matches) => setTestResult({ kind: matches ? 'matched' : 'not-matched' }),
        onError: (error) => setTestResult(describeTestFailure(error)),
      },
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header
            variant="h2"
            description="Enter your own event to test it against the event pattern."
          >
            Sample event - <i>optional</i>
          </Header>
        }
      >
        <JsonEditor
          ariaLabel="Sample event"
          value={values.sampleEvent}
          height={SAMPLE_EVENT_HEIGHT_PX}
          errorText={errors.sampleEvent}
          onChange={(sample) => change({ sampleEvent: sample })}
        />
      </Container>
      <Container header={<Header variant="h2">Event pattern</Header>}>
        <SpaceBetween size="m">
          {/* No label: the container header already names the editor */}
          <FormField stretch constraintText="The pattern must be a JSON object.">
            <JsonEditor
              ariaLabel="Event pattern"
              value={values.eventPattern}
              height={EVENT_PATTERN_HEIGHT_PX}
              errorText={errors.eventPattern}
              onChange={(eventPattern) => change({ eventPattern })}
            />
          </FormField>
          <Box>
            <Button
              formAction="none"
              disabled={!canTest}
              loading={testEventPattern.isPending}
              onClick={runTest}
            >
              Test pattern
            </Button>
          </Box>
          {testResult && <TestResultAlert result={testResult} />}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
