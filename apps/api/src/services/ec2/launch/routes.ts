import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  instanceTypeSchema,
  launchSettingsSchema,
  vpcIdSchema,
} from '../launch-templates/launch-settings.js';
import { wizardSecurityGroupSchema } from './launch-security-group.js';
import { createLaunchService } from './launch-service.js';

/** The emulator's account attribute max-instances. */
const MAX_INSTANCE_COUNT = 20;
/** A version number, or the $Latest and $Default aliases. */
const VERSION_PATTERN = /^(\d+|\$Latest|\$Default)$/;

const launchSchema = z
  .object({
    count: z.number().int().min(1).max(MAX_INSTANCE_COUNT),
    settings: launchSettingsSchema,
    launchTemplate: z
      .object({
        launchTemplateId: z
          .string()
          .regex(/^lt-[0-9a-f]+$/, 'Expected a launch template ID such as lt-0abc'),
        version: z.string().regex(VERSION_PATTERN, 'Expected a version number'),
      })
      .optional(),
    pickSubnet: z
      .object({
        vpcId: vpcIdSchema,
        instanceType: instanceTypeSchema.optional(),
        availabilityZone: z.string().min(1).optional(),
      })
      .optional(),
    createSecurityGroup: wizardSecurityGroupSchema.optional(),
  })
  .refine((input) => input.launchTemplate || input.settings.imageId, {
    message: 'Choose an AMI or a launch template',
    path: ['settings', 'imageId'],
  })
  .refine((input) => !(input.pickSubnet && input.settings.subnetId), {
    message: 'Choose a subnet or no preference, not both',
    path: ['pickSubnet'],
  });

/**
 * "Launch an instance": the launch with its security group and tags, and the requests it
 * would send for "Preview code".
 */
export function createLaunchRoutes(clients: Ec2Context) {
  const service = createLaunchService(clients.ec2);
  return new Hono()
    .post('/', validate('json', launchSchema), async (context) =>
      context.json({ launch: await service.launchInstances(context.req.valid('json')) }, 201),
    )
    .post('/preview', validate('json', launchSchema), async (context) =>
      context.json({ preview: await service.previewLaunch(context.req.valid('json')) }),
    );
}
