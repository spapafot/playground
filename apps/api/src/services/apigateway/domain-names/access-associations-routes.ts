import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AccessAssociationsService } from './access-associations-service.js';

const DOMAIN_NAME_ARN_PATTERN = /^arn:aws[a-z-]*:apigateway:[a-z0-9-]+:\d{12}:\/domainnames\/.+$/;
const ASSOCIATION_ARN_PATTERN =
  /^arn:aws[a-z-]*:apigateway:[a-z0-9-]+:\d{12}:\/domainnameaccessassociations\/.+$/;
const VPC_ENDPOINT_ID_PATTERN = /^vpce-[0-9a-f]+$/;

export const createAccessAssociationSchema = z.object({
  domainNameArn: z.string().regex(DOMAIN_NAME_ARN_PATTERN, 'Choose a private domain name'),
  vpcEndpointId: z.string().regex(VPC_ENDPOINT_ID_PATTERN, 'Choose a VPC endpoint'),
});

const deleteQuery = z.object({ arn: z.string().regex(ASSOCIATION_ARN_PATTERN) });

/** Domain name access associations let VPC endpoints call private domain names. */
export function createAccessAssociationRoutes(service: AccessAssociationsService) {
  return (
    new Hono()
      .get('/', async (context) =>
        context.json({ accessAssociations: await service.listAccessAssociations() }),
      )
      .post('/', validate('json', createAccessAssociationSchema), async (context) => {
        const accessAssociation = await service.createAccessAssociation(context.req.valid('json'));
        return context.json({ accessAssociation }, 201);
      })
      // The ARN has slashes, so it travels in the query string
      .delete('/', validate('query', deleteQuery), async (context) => {
        await service.deleteAccessAssociation(context.req.valid('query').arn);
        return context.body(null, 204);
      })
      .get('/vpc-endpoints', async (context) =>
        context.json({ vpcEndpoints: await service.listExecuteApiEndpoints() }),
      )
  );
}
