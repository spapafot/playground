import type { WarmThroughput, WarmThroughputInput } from '../../dynamodb-types';

/** DynamoDB's warm throughput for a new on-demand table. */
export const DEFAULT_WARM_READ_UNITS = 12000;
export const DEFAULT_WARM_WRITE_UNITS = 4000;

/** Units stay text while they are edited, so a cleared field is not 0. */
export interface WarmThroughputDraft {
  readUnitsPerSecond: string;
  writeUnitsPerSecond: string;
}

export interface WarmThroughputErrors {
  readUnitsPerSecond?: string;
  writeUnitsPerSecond?: string;
}

export const DEFAULT_WARM_THROUGHPUT_DRAFT: WarmThroughputDraft = {
  readUnitsPerSecond: String(DEFAULT_WARM_READ_UNITS),
  writeUnitsPerSecond: String(DEFAULT_WARM_WRITE_UNITS),
};

/** The draft for the current warm throughput of a table or a global index. */
export function warmThroughputDraftOf(warm: WarmThroughput | null): WarmThroughputDraft {
  return {
    readUnitsPerSecond: String(warm?.readUnitsPerSecond ?? DEFAULT_WARM_READ_UNITS),
    writeUnitsPerSecond: String(warm?.writeUnitsPerSecond ?? DEFAULT_WARM_WRITE_UNITS),
  };
}

function validateUnits(text: string, minimum: number): string | undefined {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) {
    return 'Enter a whole number.';
  }
  const value = Number(trimmed);
  if (value >= minimum) {
    return undefined;
  }
  return minimum > 1
    ? `Warm throughput can only be increased. Enter ${minimum.toLocaleString('en-US')} or more.`
    : 'Enter a whole number of at least 1.';
}

/** minimum is the table's current warm throughput, which can only grow. */
export function validateWarmThroughput(
  draft: WarmThroughputDraft,
  minimum: WarmThroughputInput = { readUnitsPerSecond: 1, writeUnitsPerSecond: 1 },
): WarmThroughputErrors {
  return {
    readUnitsPerSecond: validateUnits(draft.readUnitsPerSecond, minimum.readUnitsPerSecond),
    writeUnitsPerSecond: validateUnits(draft.writeUnitsPerSecond, minimum.writeUnitsPerSecond),
  };
}

export function hasWarmThroughputErrors(errors: WarmThroughputErrors): boolean {
  return errors.readUnitsPerSecond !== undefined || errors.writeUnitsPerSecond !== undefined;
}

export function isSameWarmThroughput(
  first: WarmThroughputInput,
  second: WarmThroughputInput,
): boolean {
  return (
    first.readUnitsPerSecond === second.readUnitsPerSecond &&
    first.writeUnitsPerSecond === second.writeUnitsPerSecond
  );
}

export function toWarmThroughputInput(draft: WarmThroughputDraft): WarmThroughputInput {
  return {
    readUnitsPerSecond: Number(draft.readUnitsPerSecond.trim()),
    writeUnitsPerSecond: Number(draft.writeUnitsPerSecond.trim()),
  };
}
