import { zValidator } from '@hono/zod-validator';
import type { ValidationTargets } from 'hono';
import type { ZodType } from 'zod';

/** zValidator with the API's standard error body instead of the library default. */
export function validate<Target extends keyof ValidationTargets, Schema extends ZodType>(
  target: Target,
  schema: Schema,
) {
  return zValidator(target, schema, (result, context) => {
    if (result.success) return;
    const message = result.error.issues
      .map((issue) => `${issue.path.join('.') || target}: ${issue.message}`)
      .join('; ');
    return context.json({ error: { code: 'VALIDATION_ERROR', message } }, 400);
  });
}
