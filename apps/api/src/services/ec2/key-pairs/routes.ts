import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { Ec2Context } from '../ec2-context.js';
import { tagListSchema } from '../security-groups/network-security-helpers.js';
import { createKeyPairsService } from './key-pairs-service.js';

const KEY_PAIR_ID_PATTERN = /^key-[0-9a-f]+$/;
const MAX_NAME_LENGTH = 255;
// A public key file is a few hundred bytes; 16 KiB leaves room for RFC 4716 comments
const MAX_PUBLIC_KEY_LENGTH = 16_384;
const ASCII_PATTERN = /^[\x20-\x7e]+$/;

/** The console's rule: up to 255 ASCII characters, no leading or trailing spaces. */
const keyNameSchema = z
  .string()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(ASCII_PATTERN, 'A key pair name accepts ASCII characters only')
  .refine((name) => name.trim() === name, {
    message: "The name can't have leading or trailing spaces",
  });

const keyPairParam = z.object({
  keyPairId: z.string().regex(KEY_PAIR_ID_PATTERN, 'Expected a key pair ID such as key-0abc'),
});

const createSchema = z.object({
  keyName: keyNameSchema,
  keyType: z.enum(['rsa', 'ed25519']).default('rsa'),
  keyFormat: z.enum(['pem', 'ppk']).default('pem'),
  tags: tagListSchema,
});

const importSchema = z.object({
  keyName: keyNameSchema,
  publicKeyMaterial: z.string().trim().min(1).max(MAX_PUBLIC_KEY_LENGTH),
  tags: tagListSchema,
});

export function createKeyPairsRoutes(clients: Ec2Context) {
  const service = createKeyPairsService(clients.ec2);
  return new Hono()
    .get('/', async (context) => context.json({ keyPairs: await service.listKeyPairs() }))
    .post('/', validate('json', createSchema), async (context) => {
      const keyPair = await service.createKeyPair(context.req.valid('json'));
      // The private key must not stay in any cache between the emulator and the browser
      context.header('Cache-Control', 'no-store');
      return context.json({ keyPair }, 201);
    })
    .post('/import', validate('json', importSchema), async (context) =>
      context.json({ keyPair: await service.importKeyPair(context.req.valid('json')) }, 201),
    )
    .delete('/:keyPairId', validate('param', keyPairParam), async (context) => {
      await service.deleteKeyPair(context.req.valid('param').keyPairId);
      return context.body(null, 204);
    });
}
