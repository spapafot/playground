import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';

import { ApiError } from '../../../api/client';
import { kinesisApi } from '../kinesis-api';
import type { ReadPosition, RecordsPage, StartingPosition, StreamRecord } from '../kinesis-types';

const EXPIRED_ITERATOR = 'ExpiredIteratorException';

/** One look into a shard, from "Get records" to the last "Next records". */
export interface ReadSession {
  shardId: string;
  position: StartingPosition;
  records: StreamRecord[];
  /** Null at the end of a closed shard. */
  nextIterator: string | null;
  /** Where the reading goes on when the iterator has expired, which is so after 5 minutes. */
  resumeAt: ReadPosition;
  /** How many records the last read brought. */
  lastCount: number;
  lastReadAt: Date;
}

interface ReadRequest {
  /** The session to go on with. Without one, the reading starts anew. */
  session?: ReadSession;
  shardId: string;
  position: StartingPosition;
  from: ReadPosition;
}

async function readOn(streamName: string, session: ReadSession): Promise<RecordsPage> {
  if (session.nextIterator === null) return { records: [], nextIterator: null };
  try {
    return await kinesisApi.readRecords(streamName, { iterator: session.nextIterator });
  } catch (error) {
    if (!(error instanceof ApiError) || error.code !== EXPIRED_ITERATOR) throw error;
    return kinesisApi.readRecords(streamName, session.resumeAt);
  }
}

/**
 * After the last record, or without one where the first read started. "Latest" means the time of
 * that read, so nothing that came since is left out.
 */
function resumePosition(
  request: ReadRequest,
  records: readonly StreamRecord[],
  startedAt: Date,
): ReadPosition {
  const last = records.at(-1);
  if (last) {
    return {
      shardId: request.shardId,
      startingPosition: 'AFTER_SEQUENCE_NUMBER',
      sequenceNumber: last.sequenceNumber,
    };
  }
  if (request.session) return request.session.resumeAt;
  return request.position === 'LATEST'
    ? {
        shardId: request.shardId,
        startingPosition: 'AT_TIMESTAMP',
        timestamp: startedAt.toISOString(),
      }
    : request.from;
}

export function useRecordReader(streamName: string) {
  const [session, setSession] = useState<ReadSession>();
  const reading = useMutation<ReadSession, ApiError, ReadRequest>({
    mutationFn: async (request) => {
      const startedAt = new Date();
      const page = request.session
        ? await readOn(streamName, request.session)
        : await kinesisApi.readRecords(streamName, request.from);
      return {
        shardId: request.shardId,
        position: request.position,
        records: [...(request.session?.records ?? []), ...page.records],
        nextIterator: page.nextIterator,
        resumeAt: resumePosition(request, page.records, startedAt),
        lastCount: page.records.length,
        lastReadAt: new Date(),
      };
    },
    onSuccess: setSession,
  });

  return {
    session,
    error: reading.error,
    isReading: reading.isPending,
    start: (shardId: string, position: StartingPosition, from: ReadPosition) =>
      reading.mutate({ shardId, position, from }),
    readNext: () => {
      if (!session) return;
      const { shardId, position, resumeAt } = session;
      reading.mutate({ session, shardId, position, from: resumeAt });
    },
  };
}
