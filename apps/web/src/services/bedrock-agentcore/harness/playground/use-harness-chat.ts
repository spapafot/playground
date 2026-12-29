import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { type ApiError, isNotFound } from '../../../../api/client';
import { endHarnessSession, sendHarnessMessage } from '../harness-api';
import type {
  HarnessAnswer,
  HarnessAnswerPart,
  HarnessMessageInput,
  HarnessOverrides,
} from '../harness-types';

export type ToolRequest = Extract<HarnessAnswerPart, { type: 'TOOL_USE' }>;

export type ChatEntry =
  | { id: number; from: 'user'; at: Date; title: string; text: string }
  | { id: number; from: 'harness'; at: Date; answer: HarnessAnswer };

export type Message = Pick<HarnessMessageInput, 'text' | 'toolResults'>;

interface Conversation {
  /** Null before the first answer. */
  sessionId: string | null;
  entries: ChatEntry[];
}

const NEW_CONVERSATION: Conversation = { sessionId: null, entries: [] };

export interface HarnessChat {
  /** The session that the next message goes to; empty for a new one. */
  sessionId: string;
  setSessionId: (sessionId: string) => void;
  entries: readonly ChatEntry[];
  /** The tools whose result the harness waits for. */
  openRequests: ToolRequest[];
  lastAnswer: HarnessAnswer | undefined;
  isSending: boolean;
  status: 'idle' | 'pending' | 'success' | 'error';
  error: ApiError | null;
  send: (
    message: Message,
    shown: { title: string; text: string },
    overrides: HarnessOverrides | undefined,
    onAnswer?: () => void,
  ) => void;
  /** Leaves the session as it is, and drops an answer that is still to come. */
  startNew: () => void;
  isStopping: boolean;
  /** Null when there is no session to stop. */
  stop: ((options: StopOptions) => void) | null;
}

interface StopOptions {
  onStopped: (sessionId: string) => void;
  onError: (error: ApiError) => void;
}

function toolRequests(answer: HarnessAnswer | undefined): ToolRequest[] {
  return (answer?.parts ?? [])
    .filter((part) => part.type === 'TOOL_USE')
    .filter(({ isDenied }) => !isDenied);
}

/** One conversation with a harness. The service keeps what was said in the session. */
export function useHarnessChat(harnessId: string): HarnessChat {
  const [sessionId, setSessionId] = useState('');
  const [conversation, setConversation] = useState(NEW_CONVERSATION);
  const sending = useMutation<HarnessAnswer, ApiError, HarnessMessageInput>({
    mutationFn: (input) => sendHarnessMessage(harnessId, input),
  });
  const stopping = useMutation<void, ApiError, string>({
    mutationFn: (id) => endHarnessSession(harnessId, id),
  });
  // A tool request belongs to its session, not to another one whose ID was entered
  const isSameSession = conversation.sessionId === sessionId;
  const lastEntry = conversation.entries.at(-1);
  const lastAnswer = lastEntry?.from === 'harness' ? lastEntry.answer : undefined;

  function startNew(): void {
    sending.reset();
    setSessionId('');
    setConversation(NEW_CONVERSATION);
  }

  function stop({ onStopped, onError }: StopOptions): void {
    const stoppedId = conversation.sessionId ?? '';
    function finish(): void {
      startNew();
      onStopped(stoppedId);
    }
    stopping.mutate(stoppedId, {
      onSuccess: finish,
      // It timed out or was stopped elsewhere
      onError: (error) => (isNotFound(error) ? finish() : onError(error)),
    });
  }

  return {
    sessionId,
    setSessionId,
    entries: conversation.entries,
    openRequests: isSameSession ? toolRequests(lastAnswer) : [],
    lastAnswer,
    isSending: sending.isPending,
    status: sending.status,
    error: sending.error,
    send: (message, { title, text }, overrides, onAnswer) => {
      const id = sessionId || crypto.randomUUID();
      const sentAt = new Date();
      setSessionId(id);
      // The message joins the chat with its answer, so a failed one can be sent again
      sending.mutate(
        { sessionId: id, ...message, overrides },
        {
          onSuccess: (answer) => {
            const answeredAt = new Date();
            setConversation((current) => {
              const entries = current.sessionId === id ? current.entries : [];
              const nextId = (current.entries.at(-1)?.id ?? 0) + 1;
              return {
                sessionId: id,
                entries: [
                  ...entries,
                  { id: nextId, from: 'user', at: sentAt, title, text },
                  { id: nextId + 1, from: 'harness', at: answeredAt, answer },
                ],
              };
            });
            onAnswer?.();
          },
        },
      );
    },
    startNew,
    isStopping: stopping.isPending,
    stop: conversation.sessionId === null || sending.isPending ? null : stop,
  };
}
