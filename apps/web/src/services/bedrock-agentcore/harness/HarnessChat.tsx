import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import PromptInput from '@cloudscape-design/components/prompt-input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import StatusIndicator from '@cloudscape-design/components/status-indicator';
import Textarea from '@cloudscape-design/components/textarea';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';

import './harness-chat.css';
import type { ApiError } from '../../../api/client';
import { DoubleClickGuard } from '../../../components/DoubleClickGuard';
import { JsonBlock } from '../../../components/JsonBlock';
import { RouterLink } from '../../../components/RouterLink';
import { describeFailure, useNotifications, useReportError } from '../../../shell/notifications';
import { indentJson } from '../../../utils/json';
import { endHarnessSession, sendHarnessMessage } from './harness-api';
import { formatModel } from './harness-format';
import { harnessPaths } from './harness-paths';
import type {
  Harness,
  HarnessAnswer,
  HarnessAnswerPart,
  HarnessHookEvent,
  HarnessMessageInput,
} from './harness-types';
import { HOOK_EVENT_LABELS } from './hook-values';

type ToolRequest = Extract<HarnessAnswerPart, { type: 'TOOL_USE' }>;
type HookResult = Extract<HarnessAnswerPart, { type: 'HOOK' }>;

type ChatEntry =
  | { id: number; from: 'user'; title: string; text: string }
  | { id: number; from: 'harness'; answer: HarnessAnswer };

type Message = Omit<HarnessMessageInput, 'sessionId'>;

/** The tools whose result the harness waits for. */
function toolRequests(answer: HarnessAnswer | undefined): ToolRequest[] {
  return (answer?.parts ?? [])
    .filter((part) => part.type === 'TOOL_USE')
    .filter(({ isDenied }) => !isDenied);
}

/** "Hook guard (Before an invocation): denied - No secrets here" */
function HookResultLine({ result }: { result: HookResult }) {
  const { name, event, decision, reason } = result;
  const isDenied = decision === 'deny';
  const point = HOOK_EVENT_LABELS[event as HarnessHookEvent] ?? event;
  const text = `Hook ${name} (${point}): ${isDenied ? 'denied' : 'allowed'}`;
  return (
    <StatusIndicator type={isDenied ? 'stopped' : 'success'}>
      {reason ? `${text} - ${reason}` : text}
    </StatusIndicator>
  );
}

function AnswerPart({ part }: { part: HarnessAnswerPart }) {
  if (part.type === 'TEXT') return <div className="agentcore-chat-text">{part.text}</div>;
  if (part.type === 'HOOK') return <HookResultLine result={part} />;
  return (
    <SpaceBetween size="xxs">
      <span>
        The harness asks for the tool <b>{part.name}</b>.
      </span>
      <JsonBlock label={`Input of ${part.name}`} text={indentJson(part.input)} />
    </SpaceBetween>
  );
}

function ChatEntryView({ entry, harness }: { entry: ChatEntry; harness: Harness }) {
  if (entry.from === 'user') {
    return (
      <SpaceBetween size="xxs">
        <Box variant="awsui-key-label">{entry.title}</Box>
        <div className="agentcore-chat-text">{entry.text}</div>
      </SpaceBetween>
    );
  }
  const { parts, inputTokens, outputTokens } = entry.answer;
  return (
    <SpaceBetween size="xxs">
      <Box variant="awsui-key-label">{harness.name}</Box>
      {parts.map((part, index) => (
        <AnswerPart key={index} part={part} />
      ))}
      <Box variant="small" color="text-body-secondary">
        {inputTokens ?? 0} input tokens, {outputTokens ?? 0} output tokens
      </Box>
    </SpaceBetween>
  );
}

/** What the tools returned, which the caller of the harness has to say. */
function ToolResultsForm({
  requests,
  isSending,
  onSend,
}: {
  requests: ToolRequest[];
  isSending: boolean;
  onSend: (results: Record<string, string>) => void;
}) {
  const [results, setResults] = useState<Record<string, string>>({});
  return (
    <SpaceBetween size="m">
      {requests.map(({ toolUseId, name }) => (
        <FormField
          key={toolUseId}
          label={`Result of ${name}`}
          description="The emulator runs no tool for a harness. Enter what the tool returns."
          stretch
        >
          <Textarea
            value={results[toolUseId] ?? ''}
            rows={3}
            onChange={({ detail }) =>
              setResults((current) => ({ ...current, [toolUseId]: detail.value }))
            }
          />
        </FormField>
      ))}
      <DoubleClickGuard>
        <Button variant="primary" loading={isSending} onClick={() => onSend(results)}>
          Send result
        </Button>
      </DoubleClickGuard>
    </SpaceBetween>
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
function useFocusAfterAnswer(status: string, answeredId: number | undefined) {
  const formRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const hasAnswer = status === 'success' || status === 'error';
    if (hasAnswer && isFocusLost()) {
      formRef.current?.querySelector('textarea')?.focus();
    }
  }, [status, answeredId]);
  return formRef;
}

/** Built without a capture. One session with a harness; the service keeps what was said in it. */
export function HarnessChat({ harness }: { harness: Harness }) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [sessionId, setSessionId] = useState(() => crypto.randomUUID());
  const [entries, setEntries] = useState<ChatEntry[]>([]);
  const [prompt, setPrompt] = useState('');
  const sending = useMutation<HarnessAnswer, ApiError, Message>({
    mutationFn: (message) => sendHarnessMessage(harness.id, { sessionId, ...message }),
  });
  const ending = useMutation<void, ApiError, string>({
    mutationFn: (id) => endHarnessSession(harness.id, id),
  });
  const lastEntry = entries.at(-1);
  const openRequests = toolRequests(lastEntry?.from === 'harness' ? lastEntry.answer : undefined);
  const failure = sending.error && describeFailure(sending.error, 'The harness did not answer');
  const formRef = useFocusAfterAnswer(sending.status, lastEntry?.id);

  /** The message joins the chat with its answer, so a failed one can be sent again. */
  function send(message: Message, title: string, text: string): void {
    sending.mutate(message, {
      onSuccess: (answer) => {
        setEntries((current) => [
          ...current,
          { id: current.length, from: 'user', title, text },
          { id: current.length + 1, from: 'harness', answer },
        ]);
        setPrompt('');
      },
    });
  }

  function sendPrompt(): void {
    const text = prompt.trim();
    if (text && !sending.isPending) send({ text }, 'You', text);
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

  function endSession(): void {
    ending.mutate(sessionId, {
      onSuccess: () => {
        notify({ type: 'success', content: `Session ${sessionId} ended.` });
        setSessionId(crypto.randomUUID());
        setEntries([]);
        sending.reset();
      },
      onError: (error) => reportError(error, 'Failed to end the session'),
    });
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          description={`Model: ${formatModel(harness.model)}. Session: ${sessionId}`}
          actions={
            <SpaceBetween direction="horizontal" size="s" alignItems="center">
              <RouterLink href={harnessPaths.harness(harness.id)}>View harness</RouterLink>
              <RouterLink href={harnessPaths.playground}>Test another Harness</RouterLink>
              <Button
                disabled={entries.length === 0 || sending.isPending}
                disabledReason={
                  sending.isPending ? 'The harness is still answering.' : 'No session is open yet.'
                }
                loading={ending.isPending}
                onClick={endSession}
              >
                End session
              </Button>
            </SpaceBetween>
          }
        >
          {harness.name}
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Alert type="info">
          The emulator runs no language model. It answers with a text of its own, and it fills the
          input of a tool with example values. A session stays open until you end it or it times
          out, also when you leave this page.
        </Alert>
        {entries.map((entry) => (
          <ChatEntryView key={entry.id} entry={entry} harness={harness} />
        ))}
        {sending.isPending && (
          <StatusIndicator type="loading">Waiting for the answer</StatusIndicator>
        )}
        {failure && (
          <Alert type={failure.type} header={failure.header}>
            {failure.content}
          </Alert>
        )}
        <div ref={formRef}>
          {openRequests.length > 0 ? (
            <ToolResultsForm
              key={lastEntry?.id}
              requests={openRequests}
              isSending={sending.isPending}
              onSend={sendResults}
            />
          ) : (
            <PromptInput
              value={prompt}
              ariaLabel="Message"
              placeholder="Enter a message"
              minRows={2}
              actionButtonIconName="send"
              actionButtonAriaLabel="Send message"
              disableActionButton={!prompt.trim() || sending.isPending}
              onChange={({ detail }) => setPrompt(detail.value)}
              onAction={sendPrompt}
            />
          )}
        </div>
      </SpaceBetween>
    </Container>
  );
}
