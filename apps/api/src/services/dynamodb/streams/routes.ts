import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { StreamsService } from './streams-service.js';

const KINESIS_STREAM_ARN =
  /^arn:aws[a-z-]*:kinesis:[a-z0-9-]+:\d{12}:stream\/[A-Za-z0-9_.-]{1,128}$/;

const streamArnSchema = z
  .string()
  .regex(KINESIS_STREAM_ARN, 'Enter a Kinesis data stream ARN, arn:aws:kinesis:...:stream/<name>');

const destinationSchema = z.object({
  streamArn: streamArnSchema,
  precision: z.enum(['MILLISECOND', 'MICROSECOND']).default('MILLISECOND'),
});

const disableSchema = z.object({ streamArn: streamArnSchema });

/** Amazon Kinesis data stream destinations of a table. */
export function createStreamsRoutes(service: StreamsService): Hono {
  return new Hono()
    .get('/tables/:name/kinesis-destinations', async (context) =>
      context.json({
        destinations: await service.listKinesisDestinations(context.req.param('name')),
      }),
    )
    .post(
      '/tables/:name/kinesis-destinations',
      validate('json', destinationSchema),
      async (context) => {
        const { streamArn, precision } = context.req.valid('json');
        await service.enableKinesisDestination(context.req.param('name'), streamArn, precision);
        return context.body(null, 204);
      },
    )
    .patch(
      '/tables/:name/kinesis-destinations',
      validate('json', destinationSchema),
      async (context) => {
        const { streamArn, precision } = context.req.valid('json');
        await service.updateKinesisDestination(context.req.param('name'), streamArn, precision);
        return context.body(null, 204);
      },
    )
    .post(
      '/tables/:name/kinesis-destinations/disable',
      validate('json', disableSchema),
      async (context) => {
        const { streamArn } = context.req.valid('json');
        await service.disableKinesisDestination(context.req.param('name'), streamArn);
        return context.body(null, 204);
      },
    );
}
