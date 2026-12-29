import Alert from '@cloudscape-design/components/alert';
import CopyToClipboard from '@cloudscape-design/components/copy-to-clipboard';
import PromptInput from '@cloudscape-design/components/prompt-input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import { useEffect, useRef, useState } from 'react';

import '../harness-chat.css';
import { Pane } from '../../../../components/PaneLayout';
import { describeFailure } from '../../../../shell/notifications';
import type { Harness, HarnessAnswer, HarnessOverrides } from '../harness-types';
import { ChatEntryView, chatText } from './ChatEntryView';
import { ToolResultsForm } from './ToolResultsForm';
import type { HarnessChat, Message } from './use-harness-chat';
import { usePromptHistory } from './use-prompt-history';

/** The console's value before the first answer. */
const NO_METRIC = '---';
const MAX_INPUT_ROWS = 8;

function formatMetric(value: number | null | undefined, unit = ''): string {
  return value === null || value === undefined ? NO_METRIC : `${value}${unit}`;
}

/** "Monday, January 5, 2026" */
const dayFormatter = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' });

function isSameDay(day: Date, other: Date | undefined): boolean {
  return day.toDateString() === other?.toDateString();
}

/** The line above the first message of a day. */
function DayLine({ day }: { day: Date }) {
  return <div className="agentcore-chat-day">{dayFormatter.format(day)}</div>;
}

/** The readings of the last answer. */
function Metrics({ answer }: { answer: HarnessAnswer | undefined }) {
  return (
    <div className="agentcore-chat-metrics">
      <span>Input: {formatMetric(answer?.inputTokens)}</span>
      <span>Output: {formatMetric(answer?.outputTokens)}</span>
      <span>Total: {formatMetric(answer?.totalTokens)}</span>
      <span>Latency: {formatMetric(answer?.latencyMs, 'ms')}</span>
    </div>
  );
}

/** A browser takes the focus from a disabled button only with the next frame. */
function isFocusLost(): boolean {
  const { activeElement } = document;
  return !activeElement || activeElement === document.body || activeElement.matches(':disabled');
}

/**
 * The button that sends a message is disabled or gone once the answer is there, and the keyboard
 * focus with it. This puts it into the field for the next message.
 */
function useFocusAfterAnswer(status: string, entryCount: number) {
  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hasAnswer = status === 'success' || status === 'error';
    if (hasAnswer && isFocusLost()) {
      formRef.current?.querySelector('textarea')?.focus();
    }
  }, [status, entryCount]);
  return formRef;
}

interface ChatPaneProps {
  harness: Harness;
  chat: HarnessChat;
  /** Why the last message was not sent. */
  refusal?: string;
  /** Answers the settings of this request, or null when they are not valid. */
  onSend: () => { overrides: HarnessOverrides | undefined } | null;
}

/** The left side of the Playground: what was said, and the field for the next prompt. */
export function ChatPane({ harness, chat, refusal, onSend }: ChatPaneProps) {
  const { entries, openRequests, isSending } = chat;
  const [prompt, setPrompt] = useState('');
  const [sentPrompts, setSentPrompts] = useState<string[]>([]);
  const handleKeyDown = usePromptHistory(sentPrompts, prompt, setPrompt);
  const formRef = useFocusAfterAnswer(chat.status, entries.length);
  const failure = chat.error && describeFailure(chat.error, 'The harness did not answer');

  function send(message: Message, title: string, text: string, onAnswer?: () => void): void {
    const request = onSend();
    if (request) chat.send(message, { title, text }, request.overrides, onAnswer);
  }

  function sendPrompt(): void {
    const text = prompt.trim();
    if (!text || isSending) return;
    send({ text }, 'You', text, () => {
      setSentPrompts((current) => [...current, text]);
      setPrompt('');
    });
  }

  function sendResults(results: Record<string, string>): void {
    const toolResults = openRequests.map(({ toolUseId }) => ({
      toolUseId,
      text: results[toolUseId] ?? '',
    }));
    const text = openRequests
      .map(({ toolUseId, name }) => `${name}: ${results[toolUseId] ?? ''}`)
      .join('\n');
    send({ toolResults }, 'Tool result', text);
  }

  return (
    <Pane
      title="Chat"
      hidesTitle
      isPlain
      entryCount={entries.length}
      actions={
        <>
          <CopyToClipboard
            variant="icon"
            textToCopy={chatText(entries, harness.name)}
            copyButtonAriaLabel="Copy chat"
            copySuccessText="Chat copied"
            copyErrorText="Failed to copy the chat"
            disabled={entries.length === 0}
          />
          <Metrics answer={chat.lastAnswer} />
        </>
      }
      footer={
        <div ref={formRef} className="agentcore-chat-form">
          {openRequests.length > 0 ? (
            <ToolResultsForm
              key={entries.length}
              requests={openRequests}
              isSending={isSending}
              onSend={sendResults}
            />
          ) : (
            <PromptInput
              value={prompt}
              ariaLabel="Write a prompt"
              placeholder="Write a prompt (Enter = send, Shift+Enter = new line, Arrow Up/Down = history, Esc = clear)"
              maxRows={MAX_INPUT_ROWS}
              actionButtonIconName="send"
              actionButtonAriaLabel="Send prompt"
              disableActionButton={!prompt.trim() || isSending}
              onKeyDown={handleKeyDown}
              onChange={({ detail }) => setPrompt(detail.value)}
              onAction={sendPrompt}
            />
          )}
        </div>
      }
    >
      <SpaceBetween size="l">
        {entries.length === 0 && (
          <Alert type="info">
            The emulator runs no language model. It answers with a text of its own, and it fills the
            input of a tool with example values. Of the settings under Configs, the model, the tools
            and the numbers of tokens change its answers.
          </Alert>
        )}
        {entries.flatMap((entry, index) => [
          ...(isSameDay(entry.at, entries[index - 1]?.at)
            ? []
            : [<DayLine key={`day-${entry.id}`} day={entry.at} />]),
          <ChatEntryView key={entry.id} entry={entry} harnessName={harness.name} />,
        ])}
        {isSending && <StatusIndicator type="loading">Waiting for the answer</StatusIndicator>}
        {failure && (
          <Alert type={failure.type} header={failure.header}>
            {failure.content}
          </Alert>
        )}
        {refusal && <Alert type="error">{refusal}</Alert>}
      </SpaceBetween>
    </Pane>
  );
}
