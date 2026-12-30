import type { CloudFrontClient } from '@aws-sdk/client-cloudfront';
import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { editBody } from '../../shared/edit-body.js';
import { loadedSchema } from '../cloudfront-schemas.js';
import { createKeyGroupsService } from './key-groups-service.js';
import { createPublicKeysService } from './public-keys-service.js';

const CREATED = 201;
const NO_CONTENT = 204;
const MAX_LENGTH = 128;
const MAX_KEYS_IN_GROUP = 5;

// The emulator also takes a resource without a name
const name = z
  .string()
  .max(MAX_LENGTH)
  .regex(/^[A-Za-z0-9_-]+$/, 'Use only letters, numbers, hyphens and underscores');
const description = z.string().max(MAX_LENGTH);

const newPublicKeySchema = z.object({
  name,
  description,
  encodedKey: z
    .string()
    .regex(
      /^\s*-----BEGIN PUBLIC KEY-----[\sA-Za-z0-9+/=]+-----END PUBLIC KEY-----\s*$/,
      'Enter a public key in PEM format',
    ),
});
const publicKeyFields = { description };
const keyGroupFields = {
  name,
  description,
  publicKeyIds: z
    .array(z.string().min(1))
    .min(1, 'Choose a public key')
    .max(MAX_KEYS_IN_GROUP, `A key group can have up to ${MAX_KEYS_IN_GROUP} public keys`),
};

function createPublicKeyRoutes(getClient: () => CloudFrontClient) {
  const publicKeys = createPublicKeysService(getClient);
  return new Hono()
    .get('/', async (c) => c.json({ publicKeys: await publicKeys.listPublicKeys() }))
    .post('/', validate('json', newPublicKeySchema), async (c) =>
      c.json({ publicKey: await publicKeys.createPublicKey(c.req.valid('json')) }, CREATED),
    )
    .get('/:id', async (c) =>
      c.json({ publicKey: await publicKeys.getPublicKey(c.req.param('id')) }),
    )
    .put(
      '/:id',
      validate('json', editBody(publicKeyFields, loadedSchema(publicKeyFields))),
      async (c) => {
        await publicKeys.updatePublicKey(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id', async (c) => {
      await publicKeys.deletePublicKey(c.req.param('id'));
      return c.body(null, NO_CONTENT);
    });
}

function createKeyGroupRoutes(getClient: () => CloudFrontClient) {
  const keyGroups = createKeyGroupsService(getClient);
  return new Hono()
    .get('/', async (c) => c.json({ keyGroups: await keyGroups.listKeyGroups() }))
    .post('/', validate('json', z.object(keyGroupFields)), async (c) =>
      c.json({ keyGroup: await keyGroups.createKeyGroup(c.req.valid('json')) }, CREATED),
    )
    .get('/:id', async (c) => c.json({ keyGroup: await keyGroups.getKeyGroup(c.req.param('id')) }))
    .put(
      '/:id',
      validate('json', editBody(keyGroupFields, loadedSchema(keyGroupFields))),
      async (c) => {
        await keyGroups.updateKeyGroup(c.req.param('id'), c.req.valid('json'));
        return c.body(null, NO_CONTENT);
      },
    )
    .delete('/:id', async (c) => {
      await keyGroups.deleteKeyGroup(c.req.param('id'));
      return c.body(null, NO_CONTENT);
    });
}

export function createKeyRoutes(getClient: () => CloudFrontClient) {
  return new Hono()
    .route('/public-keys', createPublicKeyRoutes(getClient))
    .route('/key-groups', createKeyGroupRoutes(getClient));
}
