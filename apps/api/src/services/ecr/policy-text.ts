import { z } from 'zod';

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

/** A policy document as text, up to the length its operation takes. */
export function policyTextSchema(maxLength: number) {
  return z
    .string()
    .min(1)
    .max(maxLength)
    .refine(isJsonObject, { message: 'The policy must be a JSON object' });
}
