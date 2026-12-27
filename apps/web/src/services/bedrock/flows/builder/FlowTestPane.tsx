import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../../components/JsonBlock';
import type { Flow, FlowRun, FlowTraceStep, FlowValue } from '../flow-types';
import { INPUT_NODE_TYPE } from './node-types';
import type { FlowTest } from './use-flow-test';

const INPUT_ROWS = 4;

function contentText(content: unknown): string {
  return typeof content === 'string' ? content : JSON.stringify(content, null, 2);
}

function TraceValues({ title, values }: { title: string; values: readonly FlowValue[] }) {
  if (values.length === 0) return null;
  return (
    <SpaceBetween size="xs">
      {values.map(({ name, content }, index) => (
        <div key={index}>
          <Box variant="awsui-key-label">{`${title}: ${name}`}</Box>
          <JsonBlock text={contentText(content)} label={`${title} ${name}`} />
        </div>
      ))}
    </SpaceBetween>
  );
}

function FlowTrace({ steps }: { steps: readonly FlowTraceStep[] }) {
  return (
    <SpaceBetween size="xs">
      {steps.map(({ nodeName, inputs, outputs }) => (
        <ExpandableSection
          key={nodeName}
          headerText={nodeName}
          headerAriaLabel={`Trace of ${nodeName}`}
        >
          <SpaceBetween size="s">
            <TraceValues title="Input" values={inputs} />
            <TraceValues title="Output" values={outputs} />
          </SpaceBetween>
        </ExpandableSection>
      ))}
    </SpaceBetween>
  );
}

function RunResult({ run }: { run: FlowRun }) {
  const [showsTrace, setShowsTrace] = useState(false);
  return (
    <SpaceBetween size="m">
      {run.outputs.map(({ nodeName, content }, index) => (
        <div key={index}>
          <Box variant="awsui-key-label">{nodeName}</Box>
          <JsonBlock text={contentText(content)} label={`Output of ${nodeName}`} />
        </div>
      ))}
      {run.outputs.length === 0 && <Box>The run reached no flow output node.</Box>}
      <Button formAction="none" onClick={() => setShowsTrace(!showsTrace)}>
        {showsTrace ? 'Hide trace' : 'Show trace'}
      </Button>
      {showsTrace && <FlowTrace steps={run.steps} />}
    </SpaceBetween>
  );
}

/** Undefined when a test can run. */
function whyNotReady(flow: Flow, hasChanges: boolean): string | undefined {
  if (hasChanges) return 'Save the flow first. A test runs the saved draft.';
  if (flow.status === 'Preparing') return 'The flow is being prepared.';
  if (flow.status !== 'Prepared') return 'The flow has errors. Correct them and save it.';
  return undefined;
}

interface FlowTestPaneProps {
  /** As it is stored now, with its current status. */
  flow: Flow;
  hasChanges: boolean;
  test: FlowTest;
}

/** The "Test flow" pane: sends a document to the flow input node of the saved draft. */
export function FlowTestPane({ flow, hasChanges, test }: FlowTestPaneProps) {
  const { input, setInput, run } = test;
  const [inputError, setInputError] = useState<string>();
  const inputNode = flow.definition?.nodes?.find(({ type }) => type === INPUT_NODE_TYPE);
  const inputType = inputNode?.outputs?.[0]?.type ?? 'String';
  const notReadyText = whyNotReady(flow, hasChanges);

  function parseInput(): { document: unknown } | null {
    if (inputType === 'String') return input ? { document: input } : null;
    try {
      return { document: JSON.parse(input) as unknown };
    } catch {
      return null;
    }
  }

  function runFlow(): void {
    const parsed = parseInput();
    setInputError(
      parsed
        ? undefined
        : inputType === 'String'
          ? 'Enter an input.'
          : 'Enter a JSON value, for example ["a", "b"].',
    );
    if (parsed) run.mutate(parsed.document);
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          actions={
            <DoubleClickGuard>
              <Button
                formAction="none"
                loading={run.isPending}
                disabled={notReadyText !== undefined}
                disabledReason={notReadyText}
                onClick={runFlow}
              >
                Run
              </Button>
            </DoubleClickGuard>
          }
        >
          Test flow
        </Header>
      }
    >
      <SpaceBetween size="m">
        <FormField
          stretch
          label={inputType === 'String' ? 'Input' : `Input (${inputType} as JSON)`}
          errorText={inputError}
        >
          <Textarea
            value={input}
            rows={INPUT_ROWS}
            placeholder="Enter the input of the flow"
            onChange={({ detail }) => setInput(detail.value)}
          />
        </FormField>
        <Box color="text-body-secondary" fontSize="body-s">
          The emulator runs conditions, code and Lambda functions. It runs no model: a prompt node
          answers a fixed notice. An iterator passes on the whole array instead of one item.
        </Box>
        {run.isPending && <StatusIndicator type="loading">Running the flow</StatusIndicator>}
        {run.error && (
          <Alert type="error" header="Failed to run the flow">
            {run.error.message}
          </Alert>
        )}
        {run.data && !run.isPending && <RunResult run={run.data} />}
      </SpaceBetween>
    </Container>
  );
}
