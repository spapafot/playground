import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useState } from 'react';

import { ApiError, isUnsupported } from '../../../api/client';
import { JsonEditor } from '../../../components/JsonEditor';
import { useReportError } from '../../../shell/notifications';
import { useTestEventPattern } from '../eventbridge-queries';
import { parseJsonObject, type SampleEventContext } from '../rule-wizard/rule-wizard-model';
import {
  AWS_EVENTS_REGISTRY,
  type SchemaDetail,
  type SchemaSummary,
} from '../schema-registry/schema-types';
import { useFetchSchema, useSchemas } from '../schema-registry/schemas-queries';
import {
  buildAwsPattern,
  buildAwsSampleEvent,
  detailTypeOf,
  schemaEventName,
  schemaSource,
} from './aws-event-samples';
import type {
  EventPatternDraft,
  EventPatternErrors,
  PatternCreationMethod,
  SampleEventType,
} from './event-pattern-draft';
import { buildSchemaPattern, defaultConditions, schemaProperties } from './schema-pattern';
import { SchemaPatternFields } from './SchemaPatternFields';

const SAMPLE_EVENT_HEIGHT_PX = 300;
const EVENT_PATTERN_HEIGHT_PX = 220;
const INVALID_PATTERN_CODE = 'InvalidEventPatternException';
const ALL_EVENTS_VALUE = '';
const ALL_EVENTS_OPTION: SelectProps.Option = { value: ALL_EVENTS_VALUE, label: 'All Events' };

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

function eventOption(schemaName: string): SelectProps.Option {
  return {
    value: schemaName,
    label: schemaEventName(schemaName),
    labelTag: schemaSource(schemaName),
  };
}

function selectedOption(value: string, options: SelectProps.Option[]): SelectProps.Option | null {
  return options.find((option) => option.value === value) ?? null;
}

interface AwsEventOptions {
  events: SelectProps.Option[];
  sources: SelectProps.Option[];
}

function toOptions(schemas: SchemaSummary[]): AwsEventOptions {
  const names = schemas.map(({ name }) => name).sort();
  const sources = [...new Set(names.map(schemaSource))];
  return {
    events: names.map(eventOption),
    sources: sources.map((source) => ({ value: source, label: source })),
  };
}

interface EventPatternFieldsProps {
  draft: EventPatternDraft;
  errors: EventPatternErrors;
  /** Account, region, ID and time of the sample events made from AWS event schemas. */
  envelope: SampleEventContext;
  onChange: (changes: Partial<EventPatternDraft>) => void;
}

/**
 * Built without a capture. The sample event, the creation method, and the event pattern with
 * "Test pattern": step 2 of the rule wizard and the Event pattern tab of the Sandbox.
 */
export function EventPatternFields({ draft, errors, envelope, onChange }: EventPatternFieldsProps) {
  const testEventPattern = useTestEventPattern();
  const fetchSchema = useFetchSchema();
  const reportError = useReportError();
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [isLoadingSchema, setIsLoadingSchema] = useState(false);
  const isForm = draft.creationMethod === 'form';
  const isSchema = draft.creationMethod === 'schema';
  const isGenerated = isForm || isSchema;
  // The registry of AWS events is read only when the user asks for one of its events
  const needsAwsEvents = draft.sampleEventType === 'aws' || isForm;
  const awsSchemas = useSchemas(needsAwsEvents ? AWS_EVENTS_REGISTRY : '');
  const options = useMemo(() => toOptions(awsSchemas.data ?? []), [awsSchemas.data]);
  const sourceEvents = options.events.filter(
    ({ value }) => value !== undefined && schemaSource(value) === draft.patternSource,
  );
  const loadingStatus = awsSchemas.isPending ? 'loading' : 'finished';

  const pattern = parseJsonObject(draft.eventPattern);
  const sampleEvent = draft.sampleEvent.trim() ? parseJsonObject(draft.sampleEvent) : {};
  const canTest = pattern !== undefined && sampleEvent !== undefined;

  function change(changes: Partial<EventPatternDraft>): void {
    // A result no longer describes the editors once either of them changes
    setTestResult(null);
    onChange(changes);
  }

  async function withSchema(
    registryName: string,
    schemaName: string,
    apply: (schema: SchemaDetail) => void,
  ): Promise<void> {
    setIsLoadingSchema(true);
    try {
      apply(await fetchSchema(registryName, schemaName));
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
      reportError(error, 'Failed to load the schema of the event');
    } finally {
      setIsLoadingSchema(false);
    }
  }

  function chooseSample(schemaName: string): void {
    change({ sampleSchemaName: schemaName });
    void withSchema(AWS_EVENTS_REGISTRY, schemaName, (schema) =>
      change({ sampleEvent: buildAwsSampleEvent(schema, envelope) }),
    );
  }

  function chooseSource(source: string): void {
    change({
      patternSource: source,
      patternSchemaName: ALL_EVENTS_VALUE,
      eventPattern: buildAwsPattern(source, null),
    });
  }

  function chooseEventType(schemaName: string): void {
    if (schemaName === ALL_EVENTS_VALUE) {
      chooseSource(draft.patternSource);
      return;
    }
    change({ patternSchemaName: schemaName });
    void withSchema(AWS_EVENTS_REGISTRY, schemaName, (schema) =>
      change({ eventPattern: buildAwsPattern(draft.patternSource, detailTypeOf(schema)) }),
    );
  }

  function chooseSchema(registryName: string, schemaName: string, keepsConditions = false): void {
    change({ schemaForPattern: schemaName });
    void withSchema(registryName, schemaName, (schema) => {
      const schemaConditions = keepsConditions ? draft.schemaConditions : defaultConditions(schema);
      change({
        schemaConditions,
        eventPattern: buildSchemaPattern(schemaConditions, schemaProperties(schema)),
      });
    });
  }

  function chooseMethod(creationMethod: PatternCreationMethod): void {
    change({ creationMethod });
    // The earlier choices of the form or of the schema make the pattern again
    if (creationMethod === 'form' && draft.patternSource) chooseEventType(draft.patternSchemaName);
    if (creationMethod === 'schema' && draft.schemaForPattern) {
      chooseSchema(draft.schemaRegistry, draft.schemaForPattern, true);
    }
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
            description="Choose an AWS event or enter your own to test it against the event pattern."
          >
            Sample event - <i>optional</i>
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Sample event type">
            <RadioGroup
              value={draft.sampleEventType}
              items={[
                { value: 'aws', label: 'AWS events' },
                { value: 'own', label: 'Enter my own' },
              ]}
              onChange={({ detail }) =>
                change({ sampleEventType: detail.value as SampleEventType })
              }
            />
          </FormField>
          {draft.sampleEventType === 'aws' && (
            <FormField
              label="Sample events"
              description="An example of the event, made from its schema in the registry of AWS events."
            >
              <Select
                selectedOption={selectedOption(draft.sampleSchemaName, options.events)}
                options={options.events}
                filteringType="auto"
                filteringPlaceholder="Find AWS event"
                virtualScroll
                statusType={loadingStatus}
                loadingText="Loading AWS events"
                placeholder="Choose a sample event"
                onChange={({ detail }) => chooseSample(detail.selectedOption.value ?? '')}
              />
            </FormField>
          )}
          <JsonEditor
            ariaLabel="Sample event"
            value={draft.sampleEvent}
            height={SAMPLE_EVENT_HEIGHT_PX}
            errorText={errors.sampleEvent}
            onChange={(sample) => change({ sampleEvent: sample })}
          />
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Creation method</Header>}>
        <FormField label="Method">
          <RadioGroup
            value={draft.creationMethod}
            items={[
              {
                value: 'schema',
                label: 'Use schema',
                description: 'Match properties of the events that a schema describes.',
              },
              {
                value: 'form',
                label: 'Use pattern form',
                description: 'Match the events of an AWS service.',
              },
              {
                value: 'json',
                label: 'Custom pattern (JSON editor)',
                description: 'Write the event pattern in JSON.',
              },
            ]}
            onChange={({ detail }) => chooseMethod(detail.value as PatternCreationMethod)}
          />
        </FormField>
      </Container>
      <Container header={<Header variant="h2">Event pattern</Header>}>
        <SpaceBetween size="m">
          {isForm && (
            <SpaceBetween size="m">
              <FormField label="AWS service" errorText={errors.patternSource}>
                <Select
                  selectedOption={selectedOption(draft.patternSource, options.sources)}
                  options={options.sources}
                  filteringType="auto"
                  filteringPlaceholder="Find AWS service"
                  virtualScroll
                  statusType={loadingStatus}
                  loadingText="Loading AWS services"
                  placeholder="Choose an AWS service"
                  onChange={({ detail }) => chooseSource(detail.selectedOption.value ?? '')}
                />
              </FormField>
              <FormField label="Event type">
                <Select
                  selectedOption={
                    draft.patternSource
                      ? (selectedOption(draft.patternSchemaName, sourceEvents) ?? ALL_EVENTS_OPTION)
                      : null
                  }
                  options={[ALL_EVENTS_OPTION, ...sourceEvents]}
                  filteringType="auto"
                  filteringPlaceholder="Find event type"
                  disabled={!draft.patternSource}
                  placeholder="Choose an AWS service first"
                  onChange={({ detail }) => chooseEventType(detail.selectedOption.value ?? '')}
                />
              </FormField>
            </SpaceBetween>
          )}
          {isSchema && (
            <SchemaPatternFields
              draft={draft}
              errors={errors}
              onChange={change}
              onSchemaChoose={(registryName, schemaName) => chooseSchema(registryName, schemaName)}
            />
          )}
          {/* No label: the container header already names the editor */}
          <FormField
            stretch
            constraintText={
              isGenerated
                ? 'Made from your choices. Choose Custom pattern to edit it.'
                : 'The pattern must be a JSON object.'
            }
          >
            <JsonEditor
              ariaLabel="Event pattern"
              value={draft.eventPattern}
              readOnly={isGenerated}
              height={EVENT_PATTERN_HEIGHT_PX}
              errorText={errors.eventPattern}
              onChange={(eventPattern) => change({ eventPattern })}
            />
          </FormField>
          <Box>
            <Button
              formAction="none"
              disabled={!canTest || isLoadingSchema}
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
