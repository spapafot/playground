import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import { KinesisClient } from '@aws-sdk/client-kinesis';
import { toApiError } from '../../emulator/errors.js';
import { createKinesisRoutes } from './routes.js';

export const STREAM_ARN = 'arn:aws:kinesis:us-east-1:000000000000:stream/orders';

/** An error as the SDK throws it. The emulator answers 400 for all of them. */
export function kinesisError(name: string, message = name): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

/** The Kinesis routes on SDK clients that the tests mock, with the error answers of the app. */
export function createTestRoutes() {
  const routes = createKinesisRoutes({
    kinesis: () => new KinesisClient({}),
    cloudwatch: () => new CloudWatchClient({}),
  });
  routes.onError((error, context) => {
    const { status, code, message } = toApiError(error);
    return context.json({ error: { code, message } }, status);
  });

  return async function send(method: string, path: string, body?: unknown) {
    const response = await routes.request(path, {
      method,
      ...(body !== undefined && {
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : undefined };
  };
}
