import { SecurityPolicy } from '@aws-sdk/client-api-gateway';
import { z } from 'zod';
import {
  apiName,
  description,
  httpUrl,
  ipAddressType,
  lambdaArn,
  MAX_STAGE_NAME_LENGTH,
  REST_METHODS,
} from '../common-schemas.js';

const MAX_PATH_PART_LENGTH = 512;
const REST_STAGE_NAME_PATTERN = /^[A-Za-z0-9_-]+$/;
/** A literal path part, a {parameter} or a greedy {proxy+} parameter. */
const PATH_PART_PATTERN = /^(\{[A-Za-z0-9._-]+\+?\}|[A-Za-z0-9._~:@!$&'()*,;=-]+)$/;

const restStageName = z
  .string()
  .max(MAX_STAGE_NAME_LENGTH)
  .regex(REST_STAGE_NAME_PATTERN, 'Stage names use letters, numbers, - and _');

export const createRestApiSchema = z.object({
  name: apiName,
  description,
  endpointType: z.enum(['REGIONAL', 'EDGE', 'PRIVATE']),
  ipAddressType,
  securityPolicy: z.enum(SecurityPolicy).optional(),
});

export const createResourceSchema = z.object({
  parentId: z.string().min(1),
  pathPart: z
    .string()
    .max(MAX_PATH_PART_LENGTH)
    .regex(PATH_PART_PATTERN, 'Use letters, numbers and -._~ or a {parameter} in braces'),
});

export const restMethodName = z.enum(REST_METHODS);

export const createMethodSchema = z.object({
  httpMethod: restMethodName,
  integration: z.discriminatedUnion('type', [
    z.object({
      type: z.literal('lambda'),
      functionArn: lambdaArn,
      proxy: z.boolean(),
      grantPermission: z.boolean(),
    }),
    z.object({ type: z.literal('http'), method: restMethodName, url: httpUrl, proxy: z.boolean() }),
    z.object({ type: z.literal('mock') }),
  ]),
});

export const testInvokeSchema = z.object({
  pathWithQueryString: z.string().optional(),
  headers: z.record(z.string().min(1), z.string()).optional(),
  body: z.string().optional(),
});

export const deployRestApiSchema = z.object({
  stageName: restStageName,
  stageDescription: description,
  description,
});
