import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { wizardSecurityGroupSchema } from '../launch/launch-security-group.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { readInstanceTemplateData } from './instance-template-data.js';
import { launchSettingsSchema } from './launch-settings.js';
import { createLaunchTemplatesService } from './launch-templates-service.js';

/** EC2's rule, as the emulator words it. */
const TEMPLATE_NAME_PATTERN = /^[A-Za-z0-9()./_-]{3,128}$/;
const MAX_DESCRIPTION_LENGTH = 255;
/** A version number, or the $Latest and $Default aliases. */
const VERSION_PATTERN = /^(\d+|\$Latest|\$Default)$/;

const templateParam = z.object({
  launchTemplateId: z
    .string()
    .regex(/^lt-[0-9a-f]+$/, 'Expected a launch template ID such as lt-0abc'),
});
const instanceParam = z.object({
  instanceId: z.string().regex(/^i-[0-9a-f]+$/, 'Expected an instance ID such as i-0abc'),
});
const versionParam = templateParam.extend({
  versionNumber: z.coerce.number().int().min(1),
});

const createTemplateSchema = z.object({
  launchTemplateName: z
    .string()
    .regex(
      TEMPLATE_NAME_PATTERN,
      'A launch template name is 3 to 128 characters of letters, digits and the characters ()./-_',
    ),
  versionDescription: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  data: launchSettingsSchema,
  tags: tagListSchema,
  createSecurityGroup: wizardSecurityGroupSchema.optional(),
});

const createVersionSchema = z.object({
  versionDescription: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  sourceVersion: z.string().regex(VERSION_PATTERN, 'Expected a version number').optional(),
  data: launchSettingsSchema,
  createSecurityGroup: wizardSecurityGroupSchema.optional(),
});

const defaultVersionSchema = z.object({ versionNumber: z.number().int().min(1) });

/**
 * Launch templates and their versions. Template tags go through the shared
 * /api/ec2/tags/:resourceId, which CreateTags supports for templates.
 */
export function createLaunchTemplatesRoutes(clients: Ec2Context) {
  const service = createLaunchTemplatesService(clients.ec2);
  return new Hono()
    .get('/', async (context) =>
      context.json({ launchTemplates: await service.listLaunchTemplates() }),
    )
    .post('/', validate('json', createTemplateSchema), async (context) =>
      context.json(
        { launchTemplate: await service.createLaunchTemplate(context.req.valid('json')) },
        201,
      ),
    )
    .get('/instance-data/:instanceId', validate('param', instanceParam), async (context) =>
      context.json({
        data: await readInstanceTemplateData(clients.ec2(), context.req.valid('param').instanceId),
      }),
    )
    .get('/:launchTemplateId', validate('param', templateParam), async (context) =>
      context.json({
        launchTemplate: await service.getLaunchTemplate(
          context.req.valid('param').launchTemplateId,
        ),
      }),
    )
    .delete('/:launchTemplateId', validate('param', templateParam), async (context) => {
      await service.deleteLaunchTemplate(context.req.valid('param').launchTemplateId);
      return context.body(null, 204);
    })
    .post(
      '/:launchTemplateId/versions',
      validate('param', templateParam),
      validate('json', createVersionSchema),
      async (context) =>
        context.json(
          {
            launchTemplateVersion: await service.createLaunchTemplateVersion(
              context.req.valid('param').launchTemplateId,
              context.req.valid('json'),
            ),
          },
          201,
        ),
    )
    .put(
      '/:launchTemplateId/default-version',
      validate('param', templateParam),
      validate('json', defaultVersionSchema),
      async (context) => {
        await service.setDefaultVersion(
          context.req.valid('param').launchTemplateId,
          context.req.valid('json').versionNumber,
        );
        return context.body(null, 204);
      },
    )
    .delete(
      '/:launchTemplateId/versions/:versionNumber',
      validate('param', versionParam),
      async (context) => {
        const { launchTemplateId, versionNumber } = context.req.valid('param');
        await service.deleteLaunchTemplateVersion(launchTemplateId, versionNumber);
        return context.body(null, 204);
      },
    );
}
