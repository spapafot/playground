import { expect } from 'vitest';
import type { liveApp } from '../../test/live-emulator.js';

const POLL_WAIT_SECONDS = 5;

export interface ReceivedMessage {
  body: string;
  receiptHandle: string;
}

/** What the live tests of the EventBridge areas need around them: queues and roles. */
export function createEventBridgeLiveHelpers(app: ReturnType<typeof liveApp>) {
  function send(method: string, path: string, body?: unknown) {
    return app.request(path, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  }

  /** Sends the request, checks its status and returns the JSON body. */
  async function sendJson<Body>(
    method: string,
    path: string,
    body?: unknown,
    expectedStatus = 200,
  ): Promise<Body> {
    const response = await send(method, path, body);
    const text = await response.text();
    expect(response.status, `${method} ${path}: ${text}`).toBe(expectedStatus);
    return (text ? JSON.parse(text) : undefined) as Body;
  }

  async function createQueue(name: string): Promise<string> {
    await sendJson('POST', '/api/sqs/queues', { name, type: 'standard' }, 201);
    const { queue } = await sendJson<{ queue: { arn: string } }>('GET', `/api/sqs/queues/${name}`);
    return queue.arn;
  }

  const deleteQueue = (name: string) => send('DELETE', `/api/sqs/queues/${name}`);

  /** Polls until the queue has a message or the attempts run out. */
  async function receiveMessages(name: string, attempts = 4): Promise<ReceivedMessage[]> {
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const { messages } = await sendJson<{ messages: ReceivedMessage[] }>(
        'POST',
        `/api/sqs/queues/${name}/receive`,
        { maxMessages: 10, waitTimeSeconds: POLL_WAIT_SECONDS },
      );
      if (messages.length > 0) return messages;
    }
    return [];
  }

  async function createRole(
    roleName: string,
    service: 'events' | 'scheduler' | 'pipes',
    usage: {
      targetArns?: string[];
      sourceArns?: string[];
      taskDefinitionArns?: string[];
      logGroupArns?: string[];
    },
  ): Promise<string> {
    const { role } = await sendJson<{ role: { arn: string } }>(
      'POST',
      '/api/eventbridge/service-roles',
      { roleName, service, ...usage },
      201,
    );
    return role.arn;
  }

  const deleteRole = (roleName: string) => send('DELETE', `/api/iam/roles/${roleName}`);

  return { send, sendJson, createQueue, deleteQueue, receiveMessages, createRole, deleteRole };
}
