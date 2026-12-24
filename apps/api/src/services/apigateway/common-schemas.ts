import { z } from 'zod';
import { isLambdaFunctionArn } from '../shared/lambda-permission.js';
import { hasStageVariable } from './lambda-permission.js';

const MAX_API_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;
/** API Gateway's tag limits: 50 tags per resource, keys up to 128 and values up to 256. */
const MAX_TAGS = 50;
const MAX_TAG_KEY_LENGTH = 128;
const MAX_TAG_VALUE_LENGTH = 256;
export const MAX_STAGE_NAME_LENGTH = 128;

export const ROUTE_METHODS = [
  'ANY',
  'GET',
  'POST',
  'PUT',
  'PATCH',
  'HEAD',
  'OPTIONS',
  'DELETE',
] as const;
export const REST_METHODS = [
  'ANY',
  'DELETE',
  'GET',
  'HEAD',
  'OPTIONS',
  'PATCH',
  'POST',
  'PUT',
] as const;

const HTTP_URL_PATTERN = /^https?:\/\/[^\s/]+/;

export const apiName = z.string().trim().min(1).max(MAX_API_NAME_LENGTH);
export const description = z.string().max(MAX_DESCRIPTION_LENGTH).optional();
export const ipAddressType = z.enum(['ipv4', 'dualstack']);
export const routeMethod = z.enum(ROUTE_METHODS);
export const httpUrl = z.string().regex(HTTP_URL_PATTERN, 'Enter an http:// or https:// URL');
/** An integration that is saved again can have a function with a stage variable. */
export const lambdaArn = z
  .string()
  .refine(
    (value) => isLambdaFunctionArn(value) || hasStageVariable(value),
    'Enter a Lambda function ARN (arn:aws:lambda:...:function:...)',
  );

export const tagsSchema = z.object({
  tags: z
    .record(z.string().min(1).max(MAX_TAG_KEY_LENGTH), z.string().max(MAX_TAG_VALUE_LENGTH))
    .refine((tags) => Object.keys(tags).length <= MAX_TAGS, {
      message: `An API can have up to ${MAX_TAGS} tags`,
    }),
});

export const saveTagsSchema = tagsSchema.extend({
  /** The tags that the page was opened with, so that only the user's changes are saved. */
  loaded: z.record(z.string(), z.string()).optional(),
});
