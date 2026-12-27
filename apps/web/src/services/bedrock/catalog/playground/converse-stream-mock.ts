import { vi } from 'vitest';

import { mockApi, type MockApiResponse } from '../../../../test/test-utils';
import { modelOptions } from '../catalog-test-data';
import type { ConverseEvent, ConverseRequest } from '../catalog-types';

const CONVERSE_STREAM_API_PATH = '/api/bedrock/runtime/converse-stream';

export const EMULATOR_REPLY = 'No language model runs in this emulator.';

/** The last line of a complete reply. */
export const REPLY_END: ConverseEvent = {
  type: 'end',
  stopReason: 'end_turn',
  inputTokens: 12,
  outputTokens: 9,
  totalTokens: 21,
  latencyMs: 4,
};

export const COMPLETE_REPLY: ConverseEvent[] = [{ type: 'text', text: EMULATOR_REPLY }, REPLY_END];

/** A running reply, which the test sends piece by piece. */
export interface MockedReply {
  request: ConverseRequest;
  /** Aborted when the page closes the connection. */
  signal: AbortSignal | null | undefined;
  send: (...events: ConverseEvent[]) => void;
  end: () => void;
  breakOff: () => void;
}

/** The whole reply, a refusal, or 'open' for a reply that the test sends itself. */
export type ReplyPlan = ConverseEvent[] | Required<MockApiResponse> | 'open';

/**
 * Mocks what the playground calls. `plan` says how each prompt is answered; the returned list
 * gets one entry for each request, in the order they came.
 */
export function mockPlayground(
  plan: (request: ConverseRequest) => ReplyPlan = () => COMPLETE_REPLY,
): MockedReply[] {
  const otherRoutes = mockApi({ '/api/bedrock/model-options': { body: modelOptions } });
  const replies: MockedReply[] = [];

  function answerPrompt(init: RequestInit | undefined): Response {
    const request = JSON.parse(String(init?.body)) as ConverseRequest;
    const encoder = new TextEncoder();
    let controller: ReadableStreamDefaultController<Uint8Array> | undefined;
    const body = new ReadableStream<Uint8Array>({
      start: (bodyController) => {
        controller = bodyController;
      },
    });
    const reply: MockedReply = {
      request,
      signal: init?.signal,
      send: (...events) => {
        for (const event of events) {
          controller?.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        }
      },
      end: () => controller?.close(),
      breakOff: () => controller?.error(new TypeError('network error')),
    };
    init?.signal?.addEventListener('abort', () =>
      controller?.error(new DOMException('The user aborted a request.', 'AbortError')),
    );
    replies.push(reply);
    const planned = plan(request);
    if (planned === 'open') return new Response(body);
    if ('status' in planned) {
      return new Response(JSON.stringify(planned.body), { status: planned.status });
    }
    reply.send(...planned);
    reply.end();
    return new Response(body);
  }

  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input) === CONVERSE_STREAM_API_PATH
        ? answerPrompt(init)
        : ((await otherRoutes(input, init)) as Response),
    ),
  );
  return replies;
}
