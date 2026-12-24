import { z } from 'zod';

export const MAX_ENTITY_NAME_LENGTH = 64;
export const MAX_GROUP_NAME_LENGTH = 128;
export const MAX_POLICY_NAME_LENGTH = 128;
export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_ACCESS_KEY_DESCRIPTION_LENGTH = 256;
export const MAX_TAG_KEY_LENGTH = 128;
export const MAX_TAG_VALUE_LENGTH = 256;
export const MAX_TAGS = 50;
export const MIN_SESSION_DURATION_SECONDS = 3600;
export const MAX_SESSION_DURATION_SECONDS = 43200;
export const ENTITY_NAME_PATTERN = /^[\w+=,.@-]+$/;
export const PATH_PATTERN = /^\/([\x21-\x7e]*\/)?$/;
export const ENTITY_NAME_MESSAGE = "Use alphanumeric and '+=,.@-_' characters";

export function entityName(maxLength: number) {
  return z.string().min(1).max(maxLength).regex(ENTITY_NAME_PATTERN, ENTITY_NAME_MESSAGE);
}

export function isJson(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

export const policyDocument = z
  .string()
  .min(1)
  .refine(isJson, 'Enter a valid JSON policy document');
export const tagsSchema = z
  .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
  .refine((tags) => Object.keys(tags).length <= MAX_TAGS, `At most ${MAX_TAGS} tags`);
export const iamPath = z.string().regex(PATH_PATTERN, 'A path starts and ends with /');
export const policyArn = z.string().startsWith('arn:', 'Enter a policy ARN');
export const policyArns = z.array(policyArn);
export const sessionDuration = z
  .number()
  .int()
  .min(MIN_SESSION_DURATION_SECONDS)
  .max(MAX_SESSION_DURATION_SECONDS);

export const documentSchema = z.object({ document: policyDocument });
export const inlinePolicySchema = z.object({
  policyName: entityName(MAX_POLICY_NAME_LENGTH),
  document: policyDocument,
});
export const tagsBodySchema = z.object({
  tags: tagsSchema,
  /** The tags that the dialog was opened with. They are only compared. */
  loaded: z.record(z.string(), z.string()).optional(),
});
export const policyArnsBodySchema = z.object({ policyArns: policyArns.min(1) });
