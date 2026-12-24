import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { S3Context } from '../s3-context.js';
import { deleteNamesSchema } from '../s3-named-items.js';
import { editEventNotificationSchema, eventNotificationSchema } from './notification-schemas.js';
import {
  deleteEventNotifications,
  saveEventNotification,
  setEventBridgeEnabled,
} from './notifications-service.js';

const eventBridgeSchema = z.object({ enabled: z.boolean() });

/** Event notifications and the Amazon EventBridge switch (/buckets/:bucket/event-notifications). */
export function createNotificationsRoutes(context: S3Context): Hono {
  const routes = new Hono();
  const path = '/buckets/:bucket/event-notifications';

  routes.post(path, validate('json', eventNotificationSchema), async (c) => {
    const input = c.req.valid('json');
    await saveEventNotification(context, c.req.param('bucket'), input, null);
    return c.json({ name: input.name }, 201);
  });

  routes.put(`${path}/:name`, validate('json', editEventNotificationSchema), async (c) => {
    const { bucket, name } = c.req.param();
    const { loaded, ...input } = c.req.valid('json');
    await saveEventNotification(context, bucket, input, name, loaded);
    return c.body(null, 204);
  });

  routes.delete(path, validate('json', deleteNamesSchema), async (c) => {
    await deleteEventNotifications(context, c.req.param('bucket'), c.req.valid('json').names);
    return c.body(null, 204);
  });

  routes.put('/buckets/:bucket/eventbridge', validate('json', eventBridgeSchema), async (c) => {
    await setEventBridgeEnabled(context, c.req.param('bucket'), c.req.valid('json').enabled);
    return c.body(null, 204);
  });

  return routes;
}
