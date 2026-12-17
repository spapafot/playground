import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../validation.js';
import { metricsQuerySchema, toMetricWindow } from '../shared/metrics-query.js';
import type { SqsService } from './sqs-service.js';

const MAX_RECEIVE_BATCH = 10;
const MAX_WAIT_TIME_SECONDS = 20;
const MAX_DELAY_SECONDS = 900;
const MAX_VISIBILITY_TIMEOUT_SECONDS = 43200;
const MAX_REDRIVE_MESSAGES_PER_SECOND = 500;

const listQueuesSchema = z.object({ prefix: z.string().optional() });

const createQueueSchema = z.object({
  name: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[A-Za-z0-9_-]+(\.fifo)?$/, 'Queue names use letters, numbers, - and _'),
  attributes: z.record(z.string(), z.string()).optional(),
  tags: z.record(z.string(), z.string()).optional(),
});

const updateQueueSchema = z.object({ attributes: z.record(z.string(), z.string()) });
const queueTagsSchema = z.object({ tags: z.record(z.string().min(1), z.string()) });

const sendMessageSchema = z.object({
  body: z.string().min(1),
  delaySeconds: z.number().int().min(0).max(MAX_DELAY_SECONDS).optional(),
  messageGroupId: z.string().min(1).optional(),
  messageDeduplicationId: z.string().min(1).optional(),
  attributes: z
    .record(z.string(), z.object({ dataType: z.string().min(1), stringValue: z.string() }))
    .optional(),
});

const receiveMessagesSchema = z.object({
  maxMessages: z.number().int().min(1).max(MAX_RECEIVE_BATCH).default(MAX_RECEIVE_BATCH),
  waitTimeSeconds: z.number().int().min(0).max(MAX_WAIT_TIME_SECONDS).default(0),
  visibilityTimeout: z.number().int().min(0).max(MAX_VISIBILITY_TIMEOUT_SECONDS).optional(),
});

const deleteMessageSchema = z.object({ receiptHandle: z.string().min(1) });

const startMoveTaskSchema = z.object({
  destinationArn: z.string().min(1).startsWith('arn:', 'Queue ARNs start with "arn:"').optional(),
  maxMessagesPerSecond: z.number().int().min(1).max(MAX_REDRIVE_MESSAGES_PER_SECOND).optional(),
});

const cancelMoveTaskSchema = z.object({ taskHandle: z.string().min(1) });

export function createSqsRoutes(service: SqsService) {
  return new Hono()
    .get('/queues', validate('query', listQueuesSchema), async (context) => {
      const { prefix } = context.req.valid('query');
      return context.json({ queues: await service.listQueues(prefix) });
    })
    .post('/queues', validate('json', createQueueSchema), async (context) => {
      const input = context.req.valid('json');
      const url = await service.createQueue(input);
      return context.json({ name: input.name, url }, 201);
    })
    .get('/queues/:name', async (context) =>
      context.json({ queue: await service.getQueue(context.req.param('name')) }),
    )
    .patch('/queues/:name', validate('json', updateQueueSchema), async (context) => {
      await service.updateQueueAttributes(
        context.req.param('name'),
        context.req.valid('json').attributes,
      );
      return context.body(null, 204);
    })
    .put('/queues/:name/tags', validate('json', queueTagsSchema), async (context) => {
      await service.setQueueTags(context.req.param('name'), context.req.valid('json').tags);
      return context.body(null, 204);
    })
    .delete('/queues/:name', async (context) => {
      await service.deleteQueue(context.req.param('name'));
      return context.body(null, 204);
    })
    .post('/queues/:name/purge', async (context) => {
      await service.purgeQueue(context.req.param('name'));
      return context.body(null, 204);
    })
    .post('/queues/:name/messages', validate('json', sendMessageSchema), async (context) => {
      const messageId = await service.sendMessage(
        context.req.param('name'),
        context.req.valid('json'),
      );
      return context.json({ messageId }, 201);
    })
    .post('/queues/:name/receive', validate('json', receiveMessagesSchema), async (context) => {
      const messages = await service.receiveMessages(
        context.req.param('name'),
        context.req.valid('json'),
      );
      return context.json({ messages });
    })
    .delete('/queues/:name/messages', validate('json', deleteMessageSchema), async (context) => {
      await service.deleteMessage(
        context.req.param('name'),
        context.req.valid('json').receiptHandle,
      );
      return context.body(null, 204);
    })
    .get('/queues/:name/metrics', validate('query', metricsQuerySchema), async (context) => {
      return context.json({
        metrics: await service.getMetrics(
          context.req.param('name'),
          toMetricWindow(context.req.valid('query')),
        ),
      });
    })
    .get('/queues/:name/dead-letter-sources', async (context) =>
      context.json({ queueNames: await service.listDeadLetterSources(context.req.param('name')) }),
    )
    .get('/queues/:name/message-move-tasks', async (context) =>
      context.json({ messageMoveTasks: await service.listMoveTasks(context.req.param('name')) }),
    )
    .post(
      '/queues/:name/message-move-tasks',
      validate('json', startMoveTaskSchema),
      async (context) => {
        const taskHandle = await service.startMoveTask(
          context.req.param('name'),
          context.req.valid('json'),
        );
        return context.json({ taskHandle }, 201);
      },
    )
    .post(
      '/queues/:name/message-move-tasks/cancel',
      validate('json', cancelMoveTaskSchema),
      async (context) =>
        context.json({
          messagesMoved: await service.cancelMoveTask(context.req.valid('json').taskHandle),
        }),
    );
}
