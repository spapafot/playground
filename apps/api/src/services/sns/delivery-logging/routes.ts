import { Hono } from 'hono';
import { listServiceRoles } from '../../shared/service-role.js';
import type { SnsAreaRoutes } from '../sns-context.js';
import { ensureDeliveryLoggingRoles } from './delivery-logging.js';

export const createDeliveryLoggingRoutes: SnsAreaRoutes = (sns) =>
  new Hono()
    .get('/service-roles', async (context) =>
      context.json({ roles: await listServiceRoles(sns.iam()) }),
    )
    .post('/delivery-logging-roles', async (context) =>
      context.json({ roles: await ensureDeliveryLoggingRoles(sns.iam()) }, 201),
    );
