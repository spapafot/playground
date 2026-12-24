import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { SnsAreaRoutes } from '../sns-context.js';
import { getSmsPreferences, SMS_TYPES, updateSmsPreferences } from './sms-service.js';

const MAX_PERCENT = 100;
/** SNS: up to 11 letters and digits, with at least one letter. */
const SENDER_ID_PATTERN = /^(?=.*[A-Za-z])[A-Za-z0-9]{1,11}$/;

const updatePreferencesSchema = z
  .object({
    defaultMessageType: z.enum(SMS_TYPES),
    defaultSenderId: z
      .string()
      .refine(
        (senderId) => senderId === '' || SENDER_ID_PATTERN.test(senderId),
        'Sender IDs use up to 11 letters and numbers, with at least one letter',
      ),
    monthlySpendLimit: z.number().int().min(0),
    deliveryStatusRoleArn: z
      .string()
      .refine((arn) => arn === '' || arn.startsWith('arn:'), 'Enter a role ARN'),
    successSampleRate: z.number().int().min(0).max(MAX_PERCENT),
    usageReportBucket: z.string(),
  })
  .partial()
  .refine((input) => Object.keys(input).length > 0, 'Send at least one preference');

export const createSmsRoutes: SnsAreaRoutes = (sns) =>
  new Hono()
    .get('/sms-preferences', async (context) =>
      context.json({ smsPreferences: await getSmsPreferences(sns.sns()) }),
    )
    .put('/sms-preferences', validate('json', updatePreferencesSchema), async (context) => {
      await updateSmsPreferences(sns.sns(), context.req.valid('json'));
      return context.body(null, 204);
    });
