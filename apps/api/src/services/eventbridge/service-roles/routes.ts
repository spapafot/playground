import {
  DeleteRoleCommand,
  DeleteRolePolicyCommand,
  GetRoleCommand,
  type IAMClient,
} from '@aws-sdk/client-iam';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { createServiceRole, listServiceRoles } from '../../shared/service-role.js';
import type { EventBridgeAreaRoutes } from '../eventbridge-context.js';
import { EventBridgeRequestError } from '../eventbridge-common.js';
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

const ROLE_NAME_PATTERN = /^[\w+=,.@-]{1,64}$/;

function roleDescription(label: string): string {
  return `Lets ${label} reach the resources it was set up with`;
}

const PLAYGROUND_DESCRIPTIONS = new Set(
  Object.values(SERVICES).map(({ label }) => roleDescription(label)),
);

/**
 * Deletes a role that POST /service-roles made, for a wizard whose create failed after it made
 * the role. Other roles are refused, so this can't be used to delete any role of the account.
 */
async function deletePlaygroundRole(iam: IAMClient, roleName: string): Promise<void> {
  const { Role: role } = await iam.send(new GetRoleCommand({ RoleName: roleName }));
  if (!PLAYGROUND_DESCRIPTIONS.has(role?.Description ?? '')) {
    throw new EventBridgeRequestError(
      'ValidationException',
      `Role ${roleName} wasn't made by Playground for EventBridge, so it is kept.`,
    );
  }
  try {
    await iam.send(new DeleteRolePolicyCommand({ RoleName: roleName, PolicyName: POLICY_NAME }));
  } catch (error) {
    // A role made without permissions has no policy to delete
    if (!(error instanceof Error) || error.name !== 'NoSuchEntityException') throw error;
  }
  await iam.send(new DeleteRoleCommand({ RoleName: roleName }));
}

const arnsSchema = z
  .array(z.string().max(MAX_ARN_LENGTH).startsWith('arn:', 'ARNs start with "arn:"'))
  .max(MAX_ROLE_ARNS)
  .default([]);

const createRoleSchema = z.object({
  roleName: z.string().regex(ROLE_NAME_PATTERN, 'Role names use 1 to 64 letters, numbers, +=,.@_-'),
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
        description: roleDescription(label),
        policyName: POLICY_NAME,
        statements: rolePermissions(usage),
      });
      return context.json({ role }, 201);
    })
    .delete(
      '/service-roles/:roleName',
      validate('param', z.object({ roleName: z.string().regex(ROLE_NAME_PATTERN) })),
      async (context) => {
        await deletePlaygroundRole(eventbridge.iam(), context.req.valid('param').roleName);
        return context.body(null, 204);
      },
    );
