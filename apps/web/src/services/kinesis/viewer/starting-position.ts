import {
  type DateTimeValue,
  EMPTY_DATE_TIME,
  isDateTimeComplete,
  toLocalDateTime,
} from '../../../components/date-time-value';
import type { ReadPosition, StartingPosition } from '../kinesis-types';

export const POSITION_LABELS: Readonly<Record<StartingPosition, string>> = {
  LATEST: 'Latest',
  TRIM_HORIZON: 'Trim horizon',
  AT_SEQUENCE_NUMBER: 'At sequence number',
  AFTER_SEQUENCE_NUMBER: 'After sequence number',
  AT_TIMESTAMP: 'At timestamp',
};

const SEQUENCE_NUMBER_PATTERN = /^\d+$/;

export interface PositionDraft {
  shardId: string;
  position: StartingPosition;
  sequenceNumber: string;
  /** In local time, as the table shows the arrival of the records. */
  timestamp: DateTimeValue;
}

export const EMPTY_POSITION: PositionDraft = {
  shardId: '',
  position: 'LATEST',
  sequenceNumber: '',
  timestamp: EMPTY_DATE_TIME,
};

export function needsSequenceNumber(position: StartingPosition): boolean {
  return position === 'AT_SEQUENCE_NUMBER' || position === 'AFTER_SEQUENCE_NUMBER';
}

/** What is wrong with the value of the chosen position. */
export function findPositionError(draft: PositionDraft): string | undefined {
  if (needsSequenceNumber(draft.position)) {
    return SEQUENCE_NUMBER_PATTERN.test(draft.sequenceNumber.trim())
      ? undefined
      : 'Enter a sequence number. It has only digits.';
  }
  if (draft.position !== 'AT_TIMESTAMP') return undefined;
  const isComplete =
    isDateTimeComplete(draft.timestamp) &&
    !Number.isNaN(Date.parse(toLocalDateTime(draft.timestamp)));
  return isComplete ? undefined : 'Enter a date and a time.';
}

/** Call it only without a position error. */
export function toReadPosition(draft: PositionDraft): ReadPosition {
  return {
    shardId: draft.shardId,
    startingPosition: draft.position,
    ...(needsSequenceNumber(draft.position) && { sequenceNumber: draft.sequenceNumber.trim() }),
    ...(draft.position === 'AT_TIMESTAMP' && {
      timestamp: new Date(toLocalDateTime(draft.timestamp)).toISOString(),
    }),
  };
}
