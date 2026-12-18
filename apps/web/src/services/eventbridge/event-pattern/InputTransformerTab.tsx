import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { JsonBlock } from '../../../components/JsonBlock';
import { JsonEditor } from '../../../components/JsonEditor';
import { parseJsonObject, type SampleEventContext } from '../rule-wizard/rule-wizard-model';
import { applyInputTransformer, type TransformerResult } from './input-transformer';

const EDITOR_HEIGHT_PX = 160;
const SAMPLE_EVENT_HEIGHT_PX = 300;
const MAX_INPUT_PATHS = 100;
const EXAMPLE_RULE_NAME = 'example-rule';
const JSON_INDENT = 2;
const DEFAULT_INPUT_PATHS = JSON.stringify(
  { instance: '$.detail.instance-id', state: '$.detail.state' },
  null,
  JSON_INDENT,
);
const DEFAULT_TEMPLATE = '"Instance <instance> is in state <state>."';

/** Names and JSON paths, or the reason they can't be used. */
function parseInputPaths(text: string): Record<string, string> | string {
  const value = parseJsonObject(text);
  if (!value) return 'The input path must be a JSON object of names and JSON paths.';
  const entries = Object.entries(value);
  if (entries.length > MAX_INPUT_PATHS) return `Use up to ${MAX_INPUT_PATHS} input paths.`;
  if (entries.some(([, path]) => typeof path !== 'string')) {
    return 'Each input path must be a JSON path in quotes, such as "$.detail.state".';
  }
  return value as Record<string, string>;
}

interface InputTransformerTabProps {
  sampleEvent: string;
  envelope: SampleEventContext;
  onSampleEventChange: (sampleEvent: string) => void;
}

/** Built without a capture. The Input transformer tab of the Sandbox, worked out in the browser. */
export function InputTransformerTab({
  sampleEvent,
  envelope,
  onSampleEventChange,
}: InputTransformerTabProps) {
  const [inputPaths, setInputPaths] = useState(DEFAULT_INPUT_PATHS);
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [result, setResult] = useState<TransformerResult | null>(null);
  const event = parseJsonObject(sampleEvent);
  const parsedPaths = parseInputPaths(inputPaths);
  const pathsError = typeof parsedPaths === 'string' ? parsedPaths : undefined;

  function generate(): void {
    if (!event || typeof parsedPaths === 'string') return;
    setResult(
      applyInputTransformer({
        event,
        inputPaths: parsedPaths,
        template,
        ruleName: EXAMPLE_RULE_NAME,
        ruleArn: `arn:aws:events:${envelope.region}:${envelope.accountId}:rule/${EXAMPLE_RULE_NAME}`,
      }),
    );
  }

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" description="The event that the input transformer reads.">
            Sample event
          </Header>
        }
      >
        <JsonEditor
          ariaLabel="Sample event"
          value={sampleEvent}
          height={SAMPLE_EVENT_HEIGHT_PX}
          errorText={event ? undefined : 'The sample event must be a JSON object.'}
          onChange={(value) => {
            setResult(null);
            onSampleEventChange(value);
          }}
        />
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="Name values of the event with JSON paths, then use the names as <name> in the template."
          >
            Target input transformer
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Input path" errorText={pathsError} stretch>
            <JsonEditor
              ariaLabel="Input path"
              value={inputPaths}
              height={EDITOR_HEIGHT_PX}
              onChange={(value) => {
                setResult(null);
                setInputPaths(value);
              }}
            />
          </FormField>
          <FormField
            label="Template"
            description="JSON, or text in quotes. Also available: <aws.events.event>, <aws.events.event.json>, <aws.events.rule-name>, <aws.events.rule-arn> and <aws.events.event.ingestion-time>."
            stretch
          >
            <JsonEditor
              ariaLabel="Template"
              language="text"
              value={template}
              height={EDITOR_HEIGHT_PX}
              onChange={(value) => {
                setResult(null);
                setTemplate(value);
              }}
            />
          </FormField>
          <Box>
            <Button
              formAction="none"
              disabled={!event || pathsError !== undefined}
              onClick={generate}
            >
              Generate output
            </Button>
          </Box>
          {result && 'error' in result && (
            <Alert type="error" header="Invalid template">
              {result.error}
            </Alert>
          )}
          {result && 'output' in result && (
            <FormField label="Output" stretch>
              <JsonBlock label="Output" text={result.output} showCopyButton />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
