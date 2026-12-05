import { useCallback, useEffect, useRef, useState } from 'react';

import { ApiError, apiClient } from '../../../api/client';
import type { ReceivedMessage } from '../../../api/types';

export interface PollSettings {
  durationSeconds: number;
  maxMessages: number;
}

export const DEFAULT_POLL_SETTINGS: PollSettings = { durationSeconds: 30, maxMessages: 10 };
export const POLL_LIMITS = {
  durationSeconds: { min: 1, max: 60 },
  maxMessages: { min: 1, max: 10 },
};

/** SQS returns at most this many messages per receive call. */
const MAX_MESSAGES_PER_RECEIVE = 10;
/** Short long-polls keep the progress bar moving and make "Stop polling" respond quickly. */
const RECEIVE_WAIT_SECONDS = 1;
/** Guards against a tight loop when the emulator answers before the wait time is over. */
const MIN_RECEIVE_INTERVAL_MS = 1000;
const PROGRESS_REFRESH_INTERVAL_MS = 250;
const MILLISECONDS_PER_SECOND = 1000;
const COMPLETE_PERCENT = 100;

export interface PollProgress {
  percent: number;
  receivesPerSecond: number;
}

export interface MessagePoller {
  isPolling: boolean;
  messages: ReceivedMessage[];
  progress: PollProgress;
  start: () => void;
  stop: () => void;
  /** Drops messages from the list, for example after they were deleted from the queue. */
  removeMessages: (messageIds: ReadonlyArray<string>) => void;
}

interface MessagePollerOptions {
  queueName: string;
  settings: PollSettings;
  onError: (error: ApiError) => void;
  /** Called when a poll ends for any reason, so queue counters can be refreshed. */
  onFinished: () => void;
}

const NO_PROGRESS: PollProgress = { percent: 0, receivesPerSecond: 0 };

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (milliseconds <= 0 || signal.aborted) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, milliseconds);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    });
  });
}

/**
 * Polls a queue with repeated receive calls until the polling duration is over, the maximum
 * message count is reached, or the caller stops it.
 */
export function useMessagePoller({
  queueName,
  settings,
  onError,
  onFinished,
}: MessagePollerOptions): MessagePoller {
  const [isPolling, setIsPolling] = useState(false);
  const [messages, setMessages] = useState<ReceivedMessage[]>([]);
  const [progress, setProgress] = useState<PollProgress>(NO_PROGRESS);
  const abortControllerRef = useRef<AbortController | null>(null);

  const stop = useCallback(() => {
    abortControllerRef.current?.abort();
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(() => {
    const isAlreadyPolling =
      abortControllerRef.current !== null && !abortControllerRef.current.signal.aborted;
    if (isAlreadyPolling) {
      return;
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;
    const { signal } = abortController;
    const durationMs = settings.durationSeconds * MILLISECONDS_PER_SECOND;
    const startedAt = Date.now();
    const receivedById = new Map<string, ReceivedMessage>();
    let receiveCallCount = 0;

    function measureProgress(): PollProgress {
      const elapsedMs = Date.now() - startedAt;
      const elapsedSeconds = elapsedMs / MILLISECONDS_PER_SECOND;
      return {
        percent: Math.min(
          COMPLETE_PERCENT,
          Math.round((elapsedMs / durationMs) * COMPLETE_PERCENT),
        ),
        receivesPerSecond: elapsedSeconds > 0 ? receiveCallCount / elapsedSeconds : 0,
      };
    }

    async function poll(): Promise<void> {
      let wasCompleted = false;
      const progressTimer = setInterval(
        () => setProgress(measureProgress()),
        PROGRESS_REFRESH_INTERVAL_MS,
      );
      try {
        while (!signal.aborted) {
          const remainingMs = durationMs - (Date.now() - startedAt);
          const remainingMessages = settings.maxMessages - receivedById.size;
          if (remainingMs <= 0 || remainingMessages <= 0) {
            wasCompleted = true;
            break;
          }
          const callStartedAt = Date.now();
          const received = await apiClient.receiveMessages(
            queueName,
            {
              maxMessages: Math.min(MAX_MESSAGES_PER_RECEIVE, remainingMessages),
              waitTimeSeconds: Math.min(
                RECEIVE_WAIT_SECONDS,
                Math.ceil(remainingMs / MILLISECONDS_PER_SECOND),
              ),
            },
            signal,
          );
          receiveCallCount += 1;
          if (received.length > 0) {
            // A message received again after its visibility timeout replaces the older copy,
            // because only the newest receipt handle can delete it.
            received.forEach((message) => receivedById.set(message.messageId, message));
            setMessages([...receivedById.values()]);
          }
          if (receivedById.size < settings.maxMessages) {
            await wait(MIN_RECEIVE_INTERVAL_MS - (Date.now() - callStartedAt), signal);
          }
        }
      } catch (error) {
        // Aborting the request also rejects it; that is the user stopping, not a failure.
        if (!signal.aborted && error instanceof ApiError) {
          onError(error);
        }
      } finally {
        clearInterval(progressTimer);
        const finalProgress = measureProgress();
        setProgress(wasCompleted ? { ...finalProgress, percent: COMPLETE_PERCENT } : finalProgress);
        abortController.abort();
        setIsPolling(false);
        onFinished();
      }
    }

    setIsPolling(true);
    setMessages([]);
    setProgress(NO_PROGRESS);
    void poll();
  }, [queueName, settings, onError, onFinished]);

  const removeMessages = useCallback((messageIds: ReadonlyArray<string>) => {
    setMessages((current) => current.filter((message) => !messageIds.includes(message.messageId)));
  }, []);

  return { isPolling, messages, progress, start, stop, removeMessages };
}
