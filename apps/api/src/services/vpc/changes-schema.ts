import { z } from 'zod';

/**
 * The body of a request that changes settings. Each setting is optional: one that is left out
 * stays as it is, so a page cannot write back what somebody else changed after it opened. Give
 * the settings no default, because that would be written for every setting that is left out.
 */
export function changesSchema<Shape extends z.ZodRawShape>(shape: Shape) {
  return z
    .strictObject(shape)
    .partial()
    .refine((changes) => Object.values(changes).some((value) => value !== undefined), {
      message: 'Expected at least one setting to change',
    });
}
