import { useCallback, useState } from 'react';

import { s3Api } from '../s3-api';
import { buildObjectKey, type UploadEntry, type UploadItem } from './upload-items';
import type { UploadSettings } from './upload-settings';

const MAX_CONCURRENT_UPLOADS = 3;
const UNKNOWN_UPLOAD_ERROR = 'The upload failed.';

export type UploadPhase = 'idle' | 'running' | 'finished';

/** Runs the task for every item, with at most `limit` tasks in flight. Tasks must not throw. */
export async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  task: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  async function runWorker(): Promise<void> {
    while (nextIndex < items.length) {
      const item = items[nextIndex];
      nextIndex += 1;
      if (item !== undefined) {
        await task(item);
      }
    }
  }
  const workerCount = Math.min(limit, items.length);
  await Promise.all(Array.from({ length: workerCount }, runWorker));
}

export interface UploadQueue {
  phase: UploadPhase;
  entries: UploadEntry[];
  /** Uploads the items and resolves with the final entry of each once all have settled. */
  start: (items: UploadItem[], settings: UploadSettings) => Promise<UploadEntry[]>;
}

export function useUploadQueue(bucketName: string, prefix: string): UploadQueue {
  const [phase, setPhase] = useState<UploadPhase>('idle');
  const [entries, setEntries] = useState<UploadEntry[]>([]);

  const start = useCallback(
    async (items: UploadItem[], settings: UploadSettings): Promise<UploadEntry[]> => {
      const entriesById = new Map<string, UploadEntry>();
      const setEntry = (entry: UploadEntry): void => {
        entriesById.set(entry.item.id, entry);
        setEntries([...entriesById.values()]);
      };
      items.forEach((item) => setEntry({ item, status: 'pending', errorMessage: null }));
      setPhase('running');

      await runWithConcurrency(items, MAX_CONCURRENT_UPLOADS, async (item) => {
        setEntry({ item, status: 'in-progress', errorMessage: null });
        try {
          await s3Api.putObject(bucketName, buildObjectKey(prefix, item), item.file, settings);
          setEntry({ item, status: 'succeeded', errorMessage: null });
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : UNKNOWN_UPLOAD_ERROR;
          setEntry({ item, status: 'failed', errorMessage });
        }
      });

      setPhase('finished');
      return [...entriesById.values()];
    },
    [bucketName, prefix],
  );

  return { phase, entries, start };
}
