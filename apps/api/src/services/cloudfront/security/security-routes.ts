import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { loadedSchema } from '../cloudfront-schemas.js';
import { saveDistribution } from '../distributions/distribution-store.js';
import { changeGeoRestriction, geoRestrictionFields } from './geo-restriction.js';
import type { ProtectionsService } from './protections-service.js';

const NO_CONTENT = 204;

export const webAclChoiceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('none') }),
  z.object({ kind: z.literal('existing'), arn: z.string().min(1) }),
  z.object({ kind: z.literal('recommended'), isMonitoring: z.boolean() }),
]);

/** What stands in front of a distribution. Below "/distributions". */
export function createSecurityRoutes(
  getClient: () => CloudFrontClient,
  protections: ProtectionsService,
) {
  return new Hono()
    .get('/:id/protections', async (c) =>
      c.json({ protections: await protections.getProtections(c.req.param('id')) }),
    )
    .put(
      '/:id/web-acl',
      validate('json', z.object({ choice: webAclChoiceSchema, loaded: z.string().nullable() })),
      async (c) => {
        await protections.updateWebAcl(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .put(
      '/:id/geo-restriction',
      validate('json', editBody(geoRestrictionFields, loadedSchema(geoRestrictionFields))),
      async (c) => {
        const { loaded, ...edited } = c.req.valid('json');
        await saveDistribution(getClient, c.req.param('id'), (config) =>
          changeGeoRestriction(config, { edited, loaded }),
        );
        return c.body(null, NO_CONTENT);
      },
    );
}
