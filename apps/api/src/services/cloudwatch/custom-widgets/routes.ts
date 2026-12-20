import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { CustomWidgetsService } from './custom-widgets-service.js';

/** Lambda takes a name, a partial ARN or a full ARN with a version or alias. */
const FUNCTION_PATTERN = /^[A-Za-z0-9_:.$-]+$/;
const MAX_FUNCTION_LENGTH = 256;
const MAX_NAME_LENGTH = 255;
const MAX_TITLE_LENGTH = 1024;
const MAX_WIDGET_ID_LENGTH = 64;
/** Pixels; a widget is never larger than a very wide screen. */
const MAX_SIZE_PX = 100_000;
const MAX_FORM_FIELD_NAME_LENGTH = 256;
/** Characters; Lambda takes events up to 6 MB, so a form field is kept well under that. */
const MAX_FORM_FIELD_VALUE_LENGTH = 100_000;

const timestamp = z.number().int().nonnegative();

const callCustomWidgetSchema = z.object({
  endpoint: z
    .string()
    .trim()
    .min(1, 'Enter a Lambda function name or ARN')
    .max(MAX_FUNCTION_LENGTH)
    .regex(FUNCTION_PATTERN, 'Enter a Lambda function name or ARN'),
  params: z.record(z.string(), z.unknown()).default({}),
  widgetContext: z.object({
    dashboardName: z.string().max(MAX_NAME_LENGTH),
    widgetId: z.string().max(MAX_WIDGET_ID_LENGTH),
    title: z.string().max(MAX_TITLE_LENGTH),
    timeRange: z.object({
      mode: z.enum(['relative', 'absolute']),
      start: timestamp,
      end: timestamp,
      relativeStart: timestamp.optional(),
    }),
    period: z.number().int().positive(),
    isAutoPeriod: z.boolean(),
    width: z.number().int().nonnegative().max(MAX_SIZE_PX),
    height: z.number().int().nonnegative().max(MAX_SIZE_PX),
  }),
  forms: z
    .record(
      z.string().min(1).max(MAX_FORM_FIELD_NAME_LENGTH),
      z.string().max(MAX_FORM_FIELD_VALUE_LENGTH),
    )
    .optional(),
});

/**
 * Custom dashboard widgets: the dashboard asks the API to call the widget's function, or the
 * function a cwdb-action element in the widget's HTML names. Get documentation is a call with
 * the parameters `{ "describe": true }`.
 */
export function createCustomWidgetsRoutes(service: CustomWidgetsService) {
  return new Hono().post(
    '/custom-widgets/call',
    validate('json', callCustomWidgetSchema),
    async (context) =>
      context.json({ result: await service.callCustomWidget(context.req.valid('json')) }),
  );
}
