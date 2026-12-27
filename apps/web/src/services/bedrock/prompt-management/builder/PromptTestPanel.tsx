import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../../config';
import { formatCount, formatLatency } from '../../catalog/catalog-format';
import type { ConverseReply, ToolUse } from '../../catalog/catalog-types';
import { toTestRequest, variablesIn, type PromptFormValues } from '../prompt-form';
import type { PromptTest } from './use-prompt-test';

const TEST_VALUE_ROWS = 2;

/** The tools that the model asks for, instead of a text or next to it. */
function ToolCalls({ toolUses }: { toolUses: readonly ToolUse[] }) {
  return (
    <SpaceBetween size="s">
      {toolUses.map(({ name, input }, index) => (
        <div key={index}>
          <Box variant="awsui-key-label">Tool call: {name}</Box>
          <JsonBlock text={JSON.stringify(input, null, 2)} label={`Input for ${name}`} />
        </div>
      ))}
      <Box color="text-body-secondary">
        The emulator runs no model. It calls a tool of the prompt and makes up the input from the
        input schema.
      </Box>
    </SpaceBetween>
  );
}

function TestReply({ reply }: { reply: ConverseReply }) {
  const { text, toolUses, cacheReadInputTokens, cacheWriteInputTokens } = reply;
  const usesCache = Boolean(cacheReadInputTokens) || Boolean(cacheWriteInputTokens);
  return (
    <SpaceBetween size="s">
      {(text !== '' || toolUses.length === 0) && <JsonBlock text={text} label="Model response" />}
      {toolUses.length > 0 && <ToolCalls toolUses={toolUses} />}
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Stop reason', value: reply.stopReason ?? EMPTY_VALUE },
          { label: 'Input tokens', value: formatCount(reply.inputTokens) },
          { label: 'Output tokens', value: formatCount(reply.outputTokens) },
          { label: 'Latency', value: formatLatency(reply.latencyMs) },
          ...(usesCache
            ? [
                { label: 'Tokens read from cache', value: formatCount(cacheReadInputTokens) },
                { label: 'Tokens written to cache', value: formatCount(cacheWriteInputTokens) },
              ]
            : []),
        ]}
      />
    </SpaceBetween>
  );
}

interface PromptTestPanelProps {
  values: PromptFormValues;
  agentArn: string | null;
  test: PromptTest;
  /** False while the prompt has errors, which the builder then shows. */
  checkPrompt?: () => boolean;
}

/** The "Test variables" and "Test window" panes. The values are not saved with the prompt. */
export function PromptTestPanel({ values, agentArn, test, checkPrompt }: PromptTestPanelProps) {
  const { testValues, setTestValue, run } = test;
  const [hasTried, setHasTried] = useState(false);
  const variables = variablesIn(values);
  const runsOnAgent = agentArn !== null && !values.modelId;

  function runPrompt(): void {
    setHasTried(true);
    const isPromptValid = checkPrompt?.() ?? true;
    if (!isPromptValid || !values.modelId || variables.some((name) => !testValues.get(name)))
      return;
    run.mutate(toTestRequest(values, testValues));
  }

  return (
    <SpaceBetween size="l">
      {variables.length > 0 && (
        <Container header={<Header variant="h2">Test variables</Header>}>
          <SpaceBetween size="m">
            {variables.map((name) => (
              <FormField
                key={name}
                label={name}
                errorText={hasTried && !testValues.get(name) ? 'Enter a test value.' : undefined}
              >
                <Textarea
                  value={testValues.get(name) ?? ''}
                  rows={TEST_VALUE_ROWS}
                  placeholder="Enter a test value"
                  onChange={({ detail }) => setTestValue(name, detail.value)}
                />
              </FormField>
            ))}
          </SpaceBetween>
        </Container>
      )}
      <Container
        header={
          <Header
            variant="h2"
            actions={
              <DoubleClickGuard>
                <Button
                  formAction="none"
                  loading={run.isPending}
                  disabled={runsOnAgent}
                  disabledReason="Playground runs prompts on models only."
                  onClick={runPrompt}
                >
                  Run
                </Button>
              </DoubleClickGuard>
            }
          >
            Test window
          </Header>
        }
      >
        <SpaceBetween size="m">
          {hasTried && !values.modelId && !runsOnAgent && (
            <Alert type="error">Select a model before you run the prompt.</Alert>
          )}
          {run.isPending && <StatusIndicator type="loading">Generating response</StatusIndicator>}
          {run.error && (
            <Alert type="error" header="Failed to run the prompt">
              {run.error.message}
            </Alert>
          )}
          {run.data && !run.isPending && <TestReply reply={run.data} />}
          {run.isIdle && (
            <Box color="text-status-inactive">Choose Run to test the prompt as it stands.</Box>
          )}
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}
