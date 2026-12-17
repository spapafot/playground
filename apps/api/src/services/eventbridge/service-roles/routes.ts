import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { createServiceRole, listServiceRoles } from '../../shared/service-role.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import { MAX_ARN_LENGTH } from '../schemas.js';
import { rolePermissions } from './role-permissions.js';

const MAX_ROLE_ARNS = 50;
const POLICY_NAME = 'PlaygroundEventBridgePolicy';

/** The services of the EventBridge family that take a role. */
const SERVICES = {
  events: { principal: 'events.amazonaws.com', label: 'EventBridge' },
  scheduler: { principal: 'scheduler.amazonaws.com', label: 'EventBridge Scheduler' },
  pipes: { principal: 'pipes.amazonaws.com', label: 'EventBridge Pipes' },
} as const;

const arnsSchema = z
  .array(z.string().max(MAX_ARN_LENGTH).startsWith('arn:', 'ARNs start with "arn:"'))
  .max(MAX_ROLE_ARNS)
  .default([]);

const createRoleSchema = z.object({
  roleName: z
    .string()
    .regex(/^[\w+=,.@-]{1,64}$/, 'Role names use 1 to 64 letters, numbers, +=,.@_-'),
  service: z.enum(['events', 'scheduler', 'pipes']),
  targetArns: arnsSchema,
  sourceArns: arnsSchema,
  taskDefinitionArns: arnsSchema,
  logGroupArns: arnsSchema,
  kmsKeyArns: arnsSchema,
});

export const createServiceRoleRoutes: EventBridgeAreaRoutes = (eventbridge) =>
  new Hono()
    .get('/service-roles', async (context) =>
      context.json({ roles: await listServiceRoles(eventbridge.iam()) }),
    )
    .post('/service-roles', validate('json', createRoleSchema), async (context) => {
      const { roleName, service, ...usage } = context.req.valid('json');
      const { principal, label } = SERVICES[service];
      const role = await createServiceRole(eventbridge.iam(), {
        roleName,
        servicePrincipal: principal,
        description: `Lets ${label} reach the resources it was set up with`,
        policyName: POLICY_NAME,
        statements: rolePermissions(usage),
      });
      return context.json({ role }, 201);
    });
