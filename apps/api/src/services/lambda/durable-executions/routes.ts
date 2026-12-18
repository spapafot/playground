import { ExecutionStatus } from '@aws-sdk/client-lambda';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { LambdaContext } from '../lambda-context.js';
import {
  getDurableExecution,
  getDurableExecutionHistory,
  listDurableExecutions,
  stopDurableExecution,
} from './durable-executions-service.js';

const listQuerySchema = z.object({
  status: z
    .enum(Object.values(ExecutionStatus) as [ExecutionStatus, ...ExecutionStatus[]])
    .optional(),
});

/** The execution ARN is one URL-encoded path segment. */
const executionParamSchema = z.object({
  name: z.string().min(1),
  executionArn: z.string().startsWith('arn:'),
});

/** The executions of a durable function: list, detail, event history and stop. */
export function createDurableExecutionsRoutes(context: LambdaContext): Hono {
  const routes = new Hono();

  routes.get('/functions/:name/durable-executions', validate('query', listQuerySchema), async (c) =>
    c.json({
      executions: await listDurableExecutions(
        context,
        c.req.param('name'),
        c.req.valid('query').status,
      ),
    }),
  );

  routes.get(
    '/functions/:name/durable-executions/:executionArn',
    validate('param', executionParamSchema),
    async (c) => {
      const { name, executionArn } = c.req.valid('param');
      return c.json({ execution: await getDurableExecution(context, name, executionArn) });
    },
  );

  routes.get(
    '/functions/:name/durable-executions/:executionArn/history',
    validate('param', executionParamSchema),
    async (c) => {
      const { name, executionArn } = c.req.valid('param');
      return c.json({ events: await getDurableExecutionHistory(context, name, executionArn) });
    },
  );

  routes.post(
    '/functions/:name/durable-executions/:executionArn/stop',
    validate('param', executionParamSchema),
    async (c) => {
      const { name, executionArn } = c.req.valid('param');
      await stopDurableExecution(context, name, executionArn);
      return c.body(null, 204);
    },
  );

  return routes;
}
