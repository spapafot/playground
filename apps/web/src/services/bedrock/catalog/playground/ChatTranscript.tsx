import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Icon from '@cloudscape-design/components/icon';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../../config';
import { formatCount, formatLatency } from '../catalog-format';
import type { ReplyUsage } from '../catalog-types';
import type { ChatTurn, PlaygroundChat } from './playground-chat';

export const EMPTY_CHAT_HINT = 'Write a prompt and choose Run to generate a response.';

function MessageText({ text }: { text: string }) {
  return <div className="bedrock-chat-text">{text}</div>;
}

function Usage({ usage }: { usage: ReplyUsage }) {
  return (
    <KeyValuePairs
      columns={4}
      items={[
        { label: 'Stop reason', value: usage.stopReason ?? EMPTY_VALUE },
        { label: 'Input tokens', value: formatCount(usage.inputTokens) },
        { label: 'Output tokens', value: formatCount(usage.outputTokens) },
        { label: 'Latency', value: formatLatency(usage.latencyMs) },
      ]}
    />
  );
}

/** The text that has arrived so far and, under it, how the reply goes on or ended. */
function Reply({ modelName, reply }: Pick<ChatTurn, 'modelName' | 'reply'>) {
  return (
    <SpaceBetween size="xs">
      <Box variant="awsui-key-label">{modelName}</Box>
      {reply.text !== '' && <MessageText text={reply.text} />}
      {reply.usage && <Usage usage={reply.usage} />}
      {reply.status === 'running' && (
        <StatusIndicator type="loading">Generating response</StatusIndicator>
      )}
      {reply.status === 'stopped' && <StatusIndicator type="stopped">Stopped</StatusIndicator>}
      {reply.status === 'failed' && (
        <Alert type="error" header="The response broke off">
          {reply.errorMessage}
        </Alert>
      )}
    </SpaceBetween>
  );
}

/**
 * The chat so far: the console's hint while it is empty, then each prompt and its reply. The
 * layout of a chat turn is built without a capture.
 */
export function ChatTranscript({ turns, runError }: Pick<PlaygroundChat, 'turns' | 'runError'>) {
  return (
    <SpaceBetween size="l">
      {turns.length === 0 && !runError && (
        <div className="bedrock-playground__hint">
          <Icon name="status-info" />
          <i>{EMPTY_CHAT_HINT}</i>
        </div>
      )}
      {turns.map(({ id, prompt, modelName, reply }) => (
        <SpaceBetween key={id} size="l">
          <SpaceBetween size="xs">
            <Box variant="awsui-key-label">User</Box>
            <MessageText text={prompt} />
          </SpaceBetween>
          <Reply modelName={modelName} reply={reply} />
        </SpaceBetween>
      ))}
      {runError && (
        <Alert type="error" header="Failed to run the prompt">
          {runError}
        </Alert>
      )}
    </SpaceBetween>
  );
}
