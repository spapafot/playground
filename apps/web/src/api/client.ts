import type { MetricSeries } from '../components/MetricChart';
import type { MetricTimeWindow } from '../components/metric-time-range';
import type {
  Bucket,
  CreatedQueue,
  CreateQueueInput,
  Health,
  QueueDetail,
  QueueSummary,
  ReceivedMessage,
  ReceiveMessagesInput,
  SendMessageInput,
  SentMessage,
  ServiceSummary,
  UpdateQueueInput,
} from './types';

export const API_BASE_PATH = '/api';
const UNSUPPORTED_CODE = 'UNSUPPORTED';
const CHANGED_SINCE_OPENED_CODE = 'ChangedSinceOpened';
const EMULATOR_UNREACHABLE_CODE = 'EMULATOR_UNREACHABLE';
/** Used when the API itself cannot be reached, so there is no HTTP status. */
const NETWORK_ERROR_STATUS = 0;
const NETWORK_ERROR_CODE = 'NETWORK_ERROR';
const UNKNOWN_ERROR_CODE = 'UNKNOWN_ERROR';
const HTTP_NO_CONTENT = 204;
const HTTP_NOT_FOUND = 404;
const DEFAULT_RAW_CONTENT_TYPE = 'application/octet-stream';

/** Error codes the AWS services use for a missing resource. */
const NOT_FOUND_CODES = new Set([
  'NoSuchBucket',
  'NoSuchKey',
  'NotFound',
  'ResourceNotFoundException',
  'NotFoundException',
  'AWS.SimpleQueueService.NonExistentQueue',
  'QueueDoesNotExist',
]);

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function isUnsupported(error: unknown): boolean {
  return error instanceof ApiError && error.code === UNSUPPORTED_CODE;
}

/** The API refused a save that was built from an older state than the current one. */
export function isChangedSinceOpened(error: unknown): boolean {
  return error instanceof ApiError && error.code === CHANGED_SINCE_OPENED_CODE;
}

export function isEmulatorUnreachable(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === EMULATOR_UNREACHABLE_CODE || error.code === NETWORK_ERROR_CODE)
  );
}

export function isNotFound(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.status === HTTP_NOT_FOUND || NOT_FOUND_CODES.has(error.code))
  );
}

interface ErrorBody {
  error: { code: string; message: string };
}

function isErrorBody(body: unknown): body is ErrorBody {
  if (typeof body !== 'object' || body === null || !('error' in body)) {
    return false;
  }
  const { error } = body;
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    typeof error.code === 'string' &&
    'message' in error &&
    typeof error.message === 'string'
  );
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    // A proxy or crashed server can answer with HTML or an empty body.
    return null;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const body = await readJson(response);
  if (isErrorBody(body)) {
    return new ApiError(response.status, body.error.code, body.error.message);
  }
  const statusText = response.statusText ? ` ${response.statusText}` : '';
  return new ApiError(
    response.status,
    UNKNOWN_ERROR_CODE,
    `The Playground API returned HTTP ${response.status}${statusText}.`,
  );
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  /** Sent as JSON. */
  body?: unknown;
  /** Sent as is, for example a file upload. Ignored when body is set. */
  rawBody?: Blob;
  /** Content type of rawBody; defaults to application/octet-stream. */
  contentType?: string;
  signal?: AbortSignal;
}

function buildRequestInit({
  method = 'GET',
  body,
  rawBody,
  contentType,
  signal,
}: RequestOptions): RequestInit {
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    return { method, signal, headers, body: JSON.stringify(body) };
  }
  if (rawBody !== undefined) {
    headers['Content-Type'] = contentType || DEFAULT_RAW_CONTENT_TYPE;
    return { method, signal, headers, body: rawBody };
  }
  return { method, signal, headers };
}

/** Every failure, including an unreachable API, is thrown as an ApiError. */
async function send(path: string, options: RequestOptions): Promise<Response> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_PATH}${path}`, buildRequestInit(options));
  } catch {
    throw new ApiError(
      NETWORK_ERROR_STATUS,
      NETWORK_ERROR_CODE,
      'The Playground API is not reachable. Check that it is running.',
    );
  }
  if (!response.ok) {
    throw await toApiError(response);
  }
  return response;
}

/**
 * Calls the Playground API under /api and returns the parsed JSON body, or undefined for 204.
 * Every failure, including an unreachable API, is thrown as an ApiError.
 */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await send(path, options);
  if (response.status === HTTP_NO_CONTENT) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

/**
 * The same for a route that answers piece by piece: yields each line of the body, which is one
 * JSON value, as soon as it is there. Aborting `signal` closes the connection.
 */
export async function* requestLines<T>(
  path: string,
  options: RequestOptions = {},
): AsyncGenerator<T, void, undefined> {
  const { body } = await send(path, options);
  if (!body) return;
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let unfinishedLine = '';
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => {
        throw new ApiError(
          NETWORK_ERROR_STATUS,
          NETWORK_ERROR_CODE,
          'The connection to the Playground API broke off.',
        );
      });
      if (done) return;
      const lines = (unfinishedLine + decoder.decode(value, { stream: true })).split('\n');
      unfinishedLine = lines.pop() ?? '';
      for (const line of lines) yield JSON.parse(line) as T;
    }
  } finally {
    // Also when the reader of the lines stops early
    void reader.cancel().catch(() => undefined);
  }
}

function queuePath(name: string): string {
  return `/sqs/queues/${encodeURIComponent(name)}`;
}

export const apiClient = {
  getHealth: (): Promise<Health> => request<Health>('/health'),

  listServices: async (): Promise<ServiceSummary[]> => {
    const body = await request<{ services: ServiceSummary[] }>('/services');
    return body.services;
  },

  listBuckets: async (): Promise<Bucket[]> => {
    const body = await request<{ buckets: Bucket[] }>('/s3/buckets');
    return body.buckets;
  },

  listQueues: async (prefix?: string): Promise<QueueSummary[]> => {
    const query = prefix ? `?prefix=${encodeURIComponent(prefix)}` : '';
    const body = await request<{ queues: QueueSummary[] }>(`/sqs/queues${query}`);
    return body.queues;
  },

  getQueue: async (name: string): Promise<QueueDetail> => {
    const body = await request<{ queue: QueueDetail }>(queuePath(name));
    return body.queue;
  },

  createQueue: (input: CreateQueueInput): Promise<CreatedQueue> =>
    request<CreatedQueue>('/sqs/queues', { method: 'POST', body: input }),

  /** Changes only the attributes and tags passed, or nothing at all when SQS refuses them. */
  updateQueue: (name: string, input: UpdateQueueInput): Promise<void> =>
    request<void>(queuePath(name), { method: 'PATCH', body: input }),

  deleteQueue: (name: string): Promise<void> =>
    request<void>(queuePath(name), { method: 'DELETE' }),

  purgeQueue: (name: string): Promise<void> =>
    request<void>(`${queuePath(name)}/purge`, { method: 'POST' }),

  sendMessage: (name: string, input: SendMessageInput): Promise<SentMessage> =>
    request<SentMessage>(`${queuePath(name)}/messages`, { method: 'POST', body: input }),

  receiveMessages: async (
    name: string,
    input: ReceiveMessagesInput,
    signal?: AbortSignal,
  ): Promise<ReceivedMessage[]> => {
    const body = await request<{ messages: ReceivedMessage[] }>(`${queuePath(name)}/receive`, {
      method: 'POST',
      body: input,
      signal,
    });
    return body.messages;
  },

  deleteMessage: (name: string, receiptHandle: string): Promise<void> =>
    request<void>(`${queuePath(name)}/messages`, { method: 'DELETE', body: { receiptHandle } }),

  getQueueMetrics: async (name: string, window: MetricTimeWindow): Promise<MetricSeries[]> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    const body = await request<{ metrics: MetricSeries[] }>(
      `${queuePath(name)}/metrics?${query.toString()}`,
    );
    return body.metrics;
  },
};
