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
const AWS_SERVICE_PATTERN = /^[a-z0-9-]+$/;
const SUBDOMAIN_PATTERN = /^[A-Za-z0-9.-]*$/;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@/-]+$/;
/** A literal path part, a {parameter} or a greedy {proxy+} parameter. */
const PATH_PART_PATTERN = /^(\{[A-Za-z0-9._-]+\+?\}|[A-Za-z0-9._~:@!$&'()*,;=-]+)$/;

export const restStageName = z
  .string()
  .max(MAX_STAGE_NAME_LENGTH)
  .regex(REST_STAGE_NAME_PATTERN, 'Stage names use letters, numbers, - and _');

export const createRestApiSchema = z.object({
  name: apiName,
  description,
  endpointType: z.enum(['REGIONAL', 'EDGE', 'PRIVATE']),
  ipAddressType,
  securityPolicy: z.enum(SecurityPolicy).optional(),
  /** Copies the resources, methods and settings of this REST API. */
  cloneFrom: z.string().min(1).optional(),
});

export const createResourceSchema = z.object({
  parentId: z.string().min(1),
  pathPart: z
    .string()
    .max(MAX_PATH_PART_LENGTH)
    .regex(PATH_PART_PATTERN, 'Use letters, numbers and -._~ or a {parameter} in braces'),
});

export const restMethodName = z.enum(REST_METHODS);

export const methodIntegrationSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('lambda'),
    functionArn: lambdaArn,
    proxy: z.boolean(),
    grantPermission: z.boolean(),
  }),
  z.object({ type: z.literal('http'), method: restMethodName, url: httpUrl, proxy: z.boolean() }),
  z.object({ type: z.literal('mock') }),
  z.object({
    type: z.literal('aws'),
    service: z.string().regex(AWS_SERVICE_PATTERN, 'Choose an AWS service'),
    subdomain: z.string().regex(SUBDOMAIN_PATTERN, 'Use letters, numbers, dots and hyphens'),
    method: restMethodName.exclude(['ANY']),
    actionType: z.enum(['action', 'path']),
    actionValue: z.string().trim().min(1, 'Enter an action name or a path override'),
    roleArn: z
      .string()
      .regex(ROLE_ARN_PATTERN, 'Enter an IAM role ARN (arn:aws:iam::...:role/...)'),
  }),
  z.object({
    type: z.literal('vpc-link'),
    method: restMethodName,
    url: httpUrl,
    proxy: z.boolean(),
    vpcLinkId: z.string().min(1, 'Choose a VPC link'),
  }),
]);

export const createMethodSchema = z.object({
  httpMethod: restMethodName,
  integration: methodIntegrationSchema,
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
