import { useEffect, useRef, useState } from 'react';

import { firehoseApi } from '../firehose-api';
import { makeDemoRecords } from './demo-data';

const BATCH_INTERVAL_MS = 1000;

interface DemoData {
  isSending: boolean;
  /** Since the last start. */
  sentCount: number;
  /** Why the sending stopped by itself. */
  failure: string | null;
  start: () => void;
  stop: () => void;
}

/** Sends a batch of made-up records every second until it is stopped or the page is left. */
export function useDemoData(streamName: string): DemoData {
  const [isSending, setIsSending] = useState(false);
  const [sentCount, setSentCount] = useState(0);
  const [failure, setFailure] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** The run that may go on. A batch that was on its way when it was stopped starts no other. */
  const currentRun = useRef(0);

  function endRun(): void {
    currentRun.current += 1;
    clearTimeout(timer.current);
  }

  useEffect(
    () => () => {
      currentRun.current += 1;
      clearTimeout(timer.current);
    },
    [],
  );

  function fail(message: string): void {
    endRun();
    setIsSending(false);
    setFailure(message);
  }

  async function sendBatch(run: number): Promise<void> {
    const records = makeDemoRecords();
    try {
      const result = await firehoseApi.putRecords(streamName, records);
      if (run !== currentRun.current) return;
      setSentCount((count) => count + records.length - result.failedCount);
      if (result.failedCount > 0) {
        fail(result.failure ?? `${result.failedCount} records were refused.`);
        return;
      }
      timer.current = setTimeout(() => void sendBatch(run), BATCH_INTERVAL_MS);
    } catch (error) {
      if (run === currentRun.current) fail(error instanceof Error ? error.message : String(error));
    }
  }

  return {
    isSending,
    sentCount,
    failure,
    start: () => {
      endRun();
      setFailure(null);
      setSentCount(0);
      setIsSending(true);
      void sendBatch(currentRun.current);
    },
    stop: () => {
      endRun();
      setIsSending(false);
    },
  };
}
