import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { DoubleClickGuard } from '../../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../../components/JsonBlock';
import { EMPTY_VALUE } from '../../../../config';
import { useSplitPanel } from '../../../../shell/split-panel';
import { formatCount, formatLatency } from '../../catalog/catalog-format';
import type { ConverseReply, ToolUse } from '../../catalog/catalog-types';
import { ClearChatIcon } from '../../catalog/playground/playground-icons';
import { toTestRequest, type PromptFormValues } from '../prompt-form';
import './prompt-builder.css';
import type { PromptTest } from './use-prompt-test';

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
        columns={2}
        items={[
          { label: 'Stop reason', value: reply.stopReason ?? EMPTY_VALUE },
          { label: 'Latency', value: formatLatency(reply.latencyMs) },
          { label: 'Input tokens', value: formatCount(reply.inputTokens) },
          { label: 'Output tokens', value: formatCount(reply.outputTokens) },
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

function TestStatus({ run }: Pick<PromptTest, 'run'>) {
  if (run.isPending) return <StatusIndicator type="loading">Generating response</StatusIndicator>;
  if (run.error) {
    return (
      <Alert type="error" header="Failed to run the prompt">
        {run.error.message}
      </Alert>
    );
  }
  if (run.data) return <TestReply reply={run.data} />;
  return (
    <Box color="text-status-inactive" textAlign="center">
      Choose Run to test the prompt as it stands.
    </Box>
  );
}

interface PromptTestWindowOptions {
  values: PromptFormValues;
  agentArn: string | null;
  test: PromptTest;
  /** False while the prompt has errors, which the builder then shows. */
  checkPrompt?: () => boolean;
}

/** The console's "Test window" beside the page. Returns whether it is open, and how to open it. */
export function usePromptTestWindow({
  values,
  agentArn,
  test: { testValues, run },
  checkPrompt,
}: PromptTestWindowOptions) {
  const { modelId } = values;
  const runsOnAgent = agentArn !== null && !modelId;

  function runPrompt(): void {
    if (checkPrompt?.() ?? true) run.mutate(toTestRequest(values, testValues));
  }

  return useSplitPanel({
    header: 'Test window',
    position: 'side',
    headerActions: (
      <Button
        variant="icon"
        iconSvg={<ClearChatIcon />}
        ariaLabel="Clear the test window"
        disabled={run.isIdle || run.isPending}
        onClick={() => run.reset()}
      />
    ),
    content: (
      <SpaceBetween size="m">
        {modelId ? (
          <TestStatus run={run} />
        ) : (
          <Box color="text-body-secondary" textAlign="center">
            {runsOnAgent ? 'Playground runs prompts on models only.' : 'Select a resource to test'}
          </Box>
        )}
        <div className="prompt-test__run">
          <DoubleClickGuard>
            <Button
              fullWidth
              variant="primary"
              iconName="caret-right-filled"
              loading={run.isPending}
              disabled={!modelId}
              onClick={runPrompt}
            >
              Run
            </Button>
          </DoubleClickGuard>
        </div>
      </SpaceBetween>
    ),
  });
}
