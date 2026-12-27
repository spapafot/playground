import { describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi } from '../test/test-utils';
import {
  ApiError,
  apiClient,
  isEmulatorUnreachable,
  isNotFound,
  isUnsupported,
  requestLines,
} from './client';

async function captureError(request: Promise<unknown>): Promise<unknown> {
  try {
    await request;
  } catch (error) {
    return error;
  }
  throw new Error('Expected the request to fail');
}

describe('apiClient', () => {
  it('should return the buckets when the request succeeds', async () => {
    // Arrange
    const bucket = {
      name: 'alpha',
      region: 'us-east-1',
      creationDate: '2026-11-14T08:00:00.000Z',
      arn: 'arn:aws:s3:::alpha',
    };
    mockApi({ '/api/s3/buckets': { body: { buckets: [bucket] } } });

    // Act
    const buckets = await apiClient.listBuckets();

    // Assert
    expect(buckets).toEqual([bucket]);
  });

  it('should map the error body to an ApiError when the response is not ok', async () => {
    // Arrange
    mockApi({
      '/api/s3/buckets': {
        status: 404,
        body: errorBody('NoSuchBucket', 'The specified bucket does not exist'),
      },
    });

    // Act
    const error = await captureError(apiClient.listBuckets());

    // Assert
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 404,
      code: 'NoSuchBucket',
      message: 'The specified bucket does not exist',
    });
  });

  it('should fall back to the HTTP status when the error body is not JSON', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>Bad gateway</html>', { status: 502 })),
    );

    // Act
    const error = await captureError(apiClient.getHealth());

    // Assert
    expect(error).toMatchObject({ status: 502, code: 'UNKNOWN_ERROR' });
    expect((error as ApiError).message).toContain('502');
  });

  it('should throw a network ApiError when the API cannot be reached', async () => {
    // Arrange
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    );

    // Act
    const error = await captureError(apiClient.listQueues());

    // Assert
    expect(error).toMatchObject({ status: 0, code: 'NETWORK_ERROR' });
    expect(isEmulatorUnreachable(error)).toBe(true);
  });

  it('should encode the queue name and prefix when building request paths', async () => {
    // Arrange
    const fetchMock = mockApi({});

    // Act
    await captureError(apiClient.getQueue('orders/eu.fifo'));
    await captureError(apiClient.listQueues('a b'));

    // Assert
    const requestedPaths = fetchMock.mock.calls.map(([input]) => String(input));
    expect(requestedPaths).toEqual([
      '/api/sqs/queues/orders%2Feu.fifo',
      '/api/sqs/queues?prefix=a%20b',
    ]);
  });
});

describe('requestLines', () => {
  const encoder = new TextEncoder();

  /** Answers every request with a body that the test writes to. */
  function stubBody() {
    const cancel = vi.fn();
    let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (bodyController) => {
        controller = bodyController;
      },
      cancel,
    });
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(body)),
    );
    return {
      cancel,
      write: (bytes: Uint8Array) => controller?.enqueue(bytes),
      close: () => controller?.close(),
      fail: () => controller?.error(new TypeError('network error')),
    };
  }

  it('should yield a line as soon as it is complete, also when a letter comes in two parts', async () => {
    // Arrange
    const { write, close } = stubBody();
    const bytes = encoder.encode('{"text":"\u03b1"}\n{"text":"b"}\n');
    const middleOfLetter = encoder.encode('{"text":"').length + 1;
    const lines = requestLines<{ text: string }>('/lines');

    // Act
    write(bytes.slice(0, middleOfLetter));
    write(bytes.slice(middleOfLetter, -1));
    const first = await lines.next();
    write(bytes.slice(-1));
    const second = await lines.next();
    close();
    const end = await lines.next();

    // Assert
    expect(first.value).toEqual({ text: '\u03b1' });
    expect(second.value).toEqual({ text: 'b' });
    expect(end.done).toBe(true);
  });

  it('should throw an ApiError when the connection breaks off', async () => {
    // Arrange
    const { write, fail } = stubBody();
    const lines = requestLines('/lines');
    write(encoder.encode('1\n'));
    await lines.next();

    // Act
    fail();
    const error = await captureError(lines.next());

    // Assert
    expect(error).toMatchObject({
      code: 'NETWORK_ERROR',
      message: 'The connection to the Playground API broke off.',
    });
  });

  it('should throw the error of the API when it answers with one', async () => {
    // Arrange
    mockApi({ '/api/lines': { status: 400, body: errorBody('ValidationException', 'No.') } });

    // Act
    const error = await captureError(requestLines('/lines').next());

    // Assert
    expect(error).toMatchObject({ status: 400, code: 'ValidationException', message: 'No.' });
  });

  it('should close the connection when the reader stops early', async () => {
    // Arrange
    const { write, cancel } = stubBody();
    write(encoder.encode('1\n2\n'));

    // Act
    for await (const line of requestLines('/lines')) {
      if (line === 1) break;
    }

    // Assert
    expect(cancel).toHaveBeenCalledOnce();
  });
});

describe('isUnsupported', () => {
  it('should return true when the error code is UNSUPPORTED', () => {
    expect(isUnsupported(new ApiError(501, 'UNSUPPORTED', 'Not implemented'))).toBe(true);
  });

  it('should return false when the error has another code', () => {
    expect(isUnsupported(new ApiError(404, 'NoSuchBucket', 'Missing'))).toBe(false);
  });

  it('should return false when the value is not an ApiError', () => {
    expect(isUnsupported(new Error('UNSUPPORTED'))).toBe(false);
  });
});

describe('isNotFound', () => {
  it('should return true when the API answered with HTTP 404', () => {
    expect(isNotFound(new ApiError(404, 'UNKNOWN_ERROR', 'Missing'))).toBe(true);
  });

  it('should return true when an AWS not-found code arrives with another status', () => {
    expect(isNotFound(new ApiError(400, 'ResourceNotFoundException', 'Missing'))).toBe(true);
    expect(isNotFound(new ApiError(400, 'QueueDoesNotExist', 'Missing'))).toBe(true);
  });

  it('should return false when the error is not about a missing resource', () => {
    expect(isNotFound(new ApiError(400, 'ValidationException', 'Bad input'))).toBe(false);
    expect(isNotFound(new Error('NotFound'))).toBe(false);
  });
});
