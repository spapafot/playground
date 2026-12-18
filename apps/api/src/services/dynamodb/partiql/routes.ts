import { Hono } from 'hono';
import { z } from 'zod';
import { attributeValueSchema } from '../attribute-codec.js';
import { validate } from '../../../validation.js';
import type { PartiqlService } from './partiql-service.js';

/** ExecuteStatement takes statements of up to 8192 characters. */
const MAX_STATEMENT_LENGTH = 8192;
const MAX_NEXT_TOKEN_LENGTH = 32_768;
const MAX_PARAMETERS = 100;

const statementSchema = z.object({
  statement: z
    .string()
    .trim()
    .min(1, 'Enter a PartiQL statement')
    .max(MAX_STATEMENT_LENGTH, 'A statement can have up to 8,192 characters'),
  parameters: z.array(attributeValueSchema).max(MAX_PARAMETERS).default([]),
  nextToken: z.string().min(1).max(MAX_NEXT_TOKEN_LENGTH).optional(),
  limit: z.number().int().min(1).optional(),
});

/** The PartiQL editor (/partiql). */
export function createPartiqlRoutes(service: PartiqlService): Hono {
  return new Hono().post('/partiql', validate('json', statementSchema), async (context) =>
    context.json({ result: await service.executeStatement(context.req.valid('json')) }),
  );
}
