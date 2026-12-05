import type { FlashbarProps } from '@cloudscape-design/components/flashbar';

import type { EventEntryInput, EventEntryResult, PutEventsResult } from '../eventbridge-types';

export const MAX_EVENT_ENTRIES = 10;
export const DEFAULT_EVENT_DETAIL = '{}';
const MAX_SOURCE_LENGTH = 256;
const MAX_DETAIL_TYPE_LENGTH = 128;
const RESERVED_SOURCE_PREFIX = 'aws.';
const MISSING_VALUE = '-';

/** One "Event entry" container while it is being edited. */
export interface EventEntryDraft {
  /** Stable React key; entries can be removed from the middle. */
  key: number;
  eventBusName: string;
  source: string;
  detailType: string;
  detail: string;
  resources: string[];
}

export interface EventEntryErrors {
  eventBusName?: string;
  source?: string;
  detailType?: string;
  detail?: string;
  /** Message per resource row index. */
  resources: Record<number, string>;
}

/** A sent entry next to the answer PutEvents gave for it. */
export interface SentEventRow {
  entryNumber: number;
  eventBusName: string;
  result: EventEntryResult;
}

let nextEntryKey = 1;

export function createEntryDraft(eventBusName: string): EventEntryDraft {
  const key = nextEntryKey;
  nextEntryKey += 1;
  return {
    key,
    eventBusName,
    source: '',
    detailType: '',
    detail: DEFAULT_EVENT_DETAIL,
    resources: [],
  };
}

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

function validateSource(source: string): string | undefined {
  if (!source) return 'Enter an event source.';
  if (source.length > MAX_SOURCE_LENGTH) {
    return `The event source can have up to ${MAX_SOURCE_LENGTH} characters.`;
  }
  if (source.startsWith(RESERVED_SOURCE_PREFIX))
    return 'The event source can\'t start with "aws.".';
  return undefined;
}

function validateDetailType(detailType: string): string | undefined {
  if (!detailType) return 'Enter a detail type.';
  if (detailType.length > MAX_DETAIL_TYPE_LENGTH) {
    return `The detail type can have up to ${MAX_DETAIL_TYPE_LENGTH} characters.`;
  }
  return undefined;
}

function validateDetail(detail: string): string | undefined {
  if (!detail.trim()) return 'Enter the event detail.';
  if (!isJsonObject(detail)) return 'The event detail must be a JSON object.';
  return undefined;
}

export function validateEntry(entry: EventEntryDraft): EventEntryErrors {
  const resources: Record<number, string> = {};
  entry.resources.forEach((resource, index) => {
    if (!resource.trim()) resources[index] = 'Enter a resource ARN.';
  });
  return {
    eventBusName: entry.eventBusName ? undefined : 'Choose an event bus.',
    source: validateSource(entry.source.trim()),
    detailType: validateDetailType(entry.detailType.trim()),
    detail: validateDetail(entry.detail),
    resources,
  };
}

export function hasEntryErrors(errors: EventEntryErrors): boolean {
  return (
    errors.eventBusName !== undefined ||
    errors.source !== undefined ||
    errors.detailType !== undefined ||
    errors.detail !== undefined ||
    Object.keys(errors.resources).length > 0
  );
}

export function toEventEntryInput(entry: EventEntryDraft): EventEntryInput {
  const resources = entry.resources.map((resource) => resource.trim());
  return {
    eventBusName: entry.eventBusName,
    source: entry.source.trim(),
    detailType: entry.detailType.trim(),
    detail: entry.detail,
    ...(resources.length > 0 ? { resources } : {}),
  };
}

/** PutEvents answers in entry order, so the rows pair up by index. */
export function toSentEventRows(
  entries: EventEntryInput[],
  result: PutEventsResult,
): SentEventRow[] {
  return entries.map((entry, index) => ({
    entryNumber: index + 1,
    eventBusName: entry.eventBusName,
    result: result.entries[index] ?? { eventId: null, errorCode: null, errorMessage: null },
  }));
}

export function isFailedResult(result: EventEntryResult): boolean {
  return result.errorCode !== null || result.eventId === null;
}

export function formatEntryError(result: EventEntryResult): string {
  if (!result.errorCode && !result.errorMessage) return MISSING_VALUE;
  return [result.errorCode, result.errorMessage].filter(Boolean).join(': ');
}

export function buildSendResultFlash(
  entryCount: number,
  result: PutEventsResult,
): { type: FlashbarProps.Type; content: string } {
  if (result.failedEntryCount === 0) {
    const content = entryCount === 1 ? '1 event sent.' : `${entryCount} events sent.`;
    return { type: 'success', content };
  }
  return {
    type: 'error',
    content: `${result.failedEntryCount} of ${entryCount} events failed.`,
  };
}
