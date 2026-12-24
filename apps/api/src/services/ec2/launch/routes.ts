import type { ResponseLaunchTemplateData } from '@aws-sdk/client-ec2';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import {
  instanceTypeSchema,
  launchSettingsSchema,
  vpcIdSchema,
} from '../launch-templates/launch-settings.js';
import { readInstanceLaunchData } from '../launch-templates/instance-template-data.js';
import { toLaunchTemplateData } from '../launch-templates/launch-settings.js';
import { settingsSourceSchema } from '../launch-templates/settings-source.js';
import { wizardSecurityGroupSchema } from './launch-security-group.js';
import { createLaunchService } from './launch-service.js';

/** The emulator's account attribute max-instances. */
const MAX_INSTANCE_COUNT = 20;

const instanceParam = z.object({
  instanceId: z.string().regex(/^i-[0-9a-f]+$/, 'Expected an instance ID such as i-0abc'),
});

const launchSchema = z
  .object({
    count: z.number().int().min(1).max(MAX_INSTANCE_COUNT),
    settings: launchSettingsSchema,
    source: settingsSourceSchema.optional(),
    pickSubnet: z
      .object({
        vpcId: vpcIdSchema,
        instanceType: instanceTypeSchema.optional(),
        availabilityZone: z.string().min(1).optional(),
      })
      .optional(),
    createSecurityGroup: wizardSecurityGroupSchema.optional(),
  })
  .refine(
    (input) => (input.source && 'launchTemplateId' in input.source) || input.settings.imageId,
    {
      message: 'Choose an AMI or a launch template',
      path: ['settings', 'imageId'],
    },
  )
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
    .get('/instance-data/:instanceId', validate('param', instanceParam), async (context) => {
      const { instanceId } = context.req.valid('param');
      const data = await readInstanceLaunchData(clients.ec2(), instanceId);
      return context.json({ data: toLaunchTemplateData(data as ResponseLaunchTemplateData) });
    })
    .post('/', validate('json', launchSchema), async (context) =>
      context.json({ launch: await service.launchInstances(context.req.valid('json')) }, 201),
    )
    .post('/preview', validate('json', launchSchema), async (context) =>
      context.json({ preview: await service.previewLaunch(context.req.valid('json')) }),
    );
}
