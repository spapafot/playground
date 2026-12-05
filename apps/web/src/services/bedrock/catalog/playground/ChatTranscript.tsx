import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Icon from '@cloudscape-design/components/icon';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import type { ApiError } from '../../../../api/client';
import { EMPTY_VALUE } from '../../../../config';
import { formatCount, formatLatency } from '../catalog-format';
import type { ConverseReply } from '../catalog-types';

export type ChatEntry =
  | { id: number; role: 'user'; text: string }
  | { id: number; role: 'assistant'; modelName: string; reply: ConverseReply };

interface ChatTranscriptProps {
  entries: readonly ChatEntry[];
  isRunning: boolean;
  runError: ApiError | null;
}

export const EMPTY_CHAT_HINT = 'Write a prompt and choose Run to generate a response.';

/** The chat as plain text, for "Copy playground chat/text". */
export function transcriptText(entries: readonly ChatEntry[]): string {
  return entries
    .map((entry) =>
      entry.role === 'user' ? `User: ${entry.text}` : `${entry.modelName}: ${entry.reply.text}`,
    )
    .join('\n\n');
}

function MessageText({ text }: { text: string }) {
  return <div className="bedrock-chat-text">{text}</div>;
}

function ReplyEntry({ modelName, reply }: { modelName: string; reply: ConverseReply }) {
  return (
    <SpaceBetween size="xs">
      <Box variant="awsui-key-label">{modelName}</Box>
      <MessageText text={reply.text} />
      <KeyValuePairs
        columns={4}
        items={[
          { label: 'Stop reason', value: reply.stopReason ?? EMPTY_VALUE },
          { label: 'Input tokens', value: formatCount(reply.inputTokens) },
          { label: 'Output tokens', value: formatCount(reply.outputTokens) },
          { label: 'Latency', value: formatLatency(reply.latencyMs) },
        ]}
      />
    </SpaceBetween>
  );
}

/**
 * The chat so far: the console's hint while it is empty, then each prompt and its reply. The
 * layout of a chat turn is built without a capture.
 */
export function ChatTranscript({ entries, isRunning, runError }: ChatTranscriptProps) {
  return (
    <SpaceBetween size="l">
      {entries.length === 0 && !runError && (
        <div className="bedrock-playground__hint">
          <Icon name="status-info" />
          <i>{EMPTY_CHAT_HINT}</i>
        </div>
      )}
      {entries.map((entry) =>
        entry.role === 'user' ? (
          <SpaceBetween key={entry.id} size="xs">
            <Box variant="awsui-key-label">User</Box>
            <MessageText text={entry.text} />
          </SpaceBetween>
        ) : (
          <ReplyEntry key={entry.id} modelName={entry.modelName} reply={entry.reply} />
        ),
      )}
      {isRunning && <StatusIndicator type="loading">Generating response</StatusIndicator>}
      {runError && (
        <Alert type="error" header="Failed to run the prompt">
          {runError.message}
        </Alert>
      )}
    </SpaceBetween>
  );
}
