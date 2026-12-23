import { z } from 'zod';

function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

const NOT_AN_OBJECT = { message: 'The policy must be a JSON object' };

/** A policy document as text, up to the length its operation takes. */
export function policyTextSchema(maxLength: number) {
  return z.string().min(1).max(maxLength).refine(isJsonObject, NOT_AN_OBJECT);
}

/**
 * The policy that a page loaded, null for none: a change needs it to be the current one. It has no
 * length limit, as ECR stores a policy with more spaces than it was sent with.
 */
export const loadedPolicySchema = z.string().refine(isJsonObject, NOT_AN_OBJECT).nullable();
