import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { HttpLoggingService } from './http-logging-service.js';

const MAX_FORMAT_LENGTH = 10000;
const LOG_GROUP_ARN_PATTERN = /^arn:aws[a-z-]*:logs:[a-z0-9-]+:\d{12}:log-group:[\w#./-]+$/;
const REQUEST_ID_VARIABLES = ['$context.requestId', '$context.extendedRequestId'];

export const HTTP_ACCESS_LOG_PATH = '/http-apis/:apiId/stages/:stageName/access-log';

export const accessLogSchema = z.object({
  destinationArn: z
    .string()
    .regex(LOG_GROUP_ARN_PATTERN, 'Enter the ARN of a CloudWatch Logs log group'),
  format: z
    .string()
    .trim()
    .min(1)
    .max(MAX_FORMAT_LENGTH)
    .refine(
      (format) => REQUEST_ID_VARIABLES.some((variable) => format.includes(variable)),
      'The format must include $context.requestId or $context.extendedRequestId',
    ),
});

/** With the settings that the dialog was opened with, null for access logging that was off. */
export const saveAccessLogSchema = accessLogSchema.extend({
  loaded: z.object({ destinationArn: z.string(), format: z.string() }).nullable().optional(),
});

const stageParams = z.object({ apiId: z.string().min(1), stageName: z.string().min(1) });

export function createHttpLoggingRoutes(service: HttpLoggingService) {
  return new Hono()
    .put(
      '/',
      validate('param', stageParams),
      validate('json', saveAccessLogSchema),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const stage = await service.updateAccessLog(apiId, stageName, context.req.valid('json'));
        return context.json({ stage });
      },
    )
    .delete('/', validate('param', stageParams), async (context) => {
      const { apiId, stageName } = context.req.valid('param');
      return context.json({ stage: await service.deleteAccessLog(apiId, stageName) });
    });
}
