import { z } from 'zod';
import { isLambdaFunctionArn } from '../../shared/lambda-permission.js';

const MAX_NAME_LENGTH = 128;
const MAX_TTL_SECONDS = 3600;
const ROLE_ARN_PATTERN = /^arn:aws[a-z-]*:iam::\d{12}:role\/[\w+=,.@/-]+$/;
const USER_POOL_ARN_PATTERN = /^arn:aws[a-z-]*:cognito-idp:[a-z0-9-]+:\d{12}:userpool\/[\w-]+$/;
const HEADER_SOURCE_PATTERN = /^method\.request\.header\.[A-Za-z0-9!#$%&'*+.^_`|~-]+$/;
const IDENTITY_SOURCE_PATTERN =
  /^(method\.request\.(header|querystring|multivalueheader|multivaluequerystring)\.[^\s,]+|context\.[A-Za-z0-9_.$-]+|stageVariables\.[A-Za-z0-9_.-]+)$/;

function identitySources(value: string): string[] {
  return value
    .split(',')
    .map((source) => source.trim())
    .filter(Boolean);
}

function isRegularExpression(value: string): boolean {
  try {
    new RegExp(value);
    return true;
  } catch {
    return false;
  }
}

const authorizerFields = z.object({
  name: z.string().trim().min(1, 'Enter an authorizer name').max(MAX_NAME_LENGTH),
  type: z.enum(['TOKEN', 'REQUEST', 'COGNITO_USER_POOLS']),
  functionArn: z
    .string()
    .refine(isLambdaFunctionArn, 'Enter a Lambda function ARN (arn:aws:lambda:...:function:...)')
    .nullable(),
  grantPermission: z.boolean(),
  credentials: z
    .string()
    .regex(ROLE_ARN_PATTERN, 'Enter an IAM role ARN (arn:aws:iam::...:role/...)')
    .nullable(),
  identitySource: z.string(),
  identityValidationExpression: z
    .string()
    .refine(isRegularExpression, 'Enter a valid regular expression'),
  resultTtlInSeconds: z.number().int().min(0).max(MAX_TTL_SECONDS),
  providerArns: z.array(z.string().regex(USER_POOL_ARN_PATTERN, 'Enter a Cognito user pool ARN')),
});

type AuthorizerFields = Partial<z.infer<typeof authorizerFields>>;

/** A setting that the input leaves out passes, also for the type that the sources depend on. */
function checkIdentitySource(input: AuthorizerFields, context: z.RefinementCtx): void {
  if (input.identitySource === undefined) return;
  const sources = identitySources(input.identitySource);
  if (input.type === 'TOKEN' || input.type === 'COGNITO_USER_POOLS') {
    if (sources.length !== 1 || !HEADER_SOURCE_PATTERN.test(sources[0] ?? '')) {
      context.addIssue({
        code: 'custom',
        path: ['identitySource'],
        message: 'Enter one header as method.request.header.<name>',
      });
    }
    return;
  }
  if (sources.some((source) => !IDENTITY_SOURCE_PATTERN.test(source))) {
    context.addIssue({
      code: 'custom',
      path: ['identitySource'],
      message: 'Identity sources are headers, query strings, context or stage variables',
    });
  }
  // API Gateway caches by the identity sources, so caching needs at least one
  if (sources.length === 0 && input.resultTtlInSeconds) {
    context.addIssue({
      code: 'custom',
      path: ['identitySource'],
      message: 'Add an identity source, or turn authorization caching off',
    });
  }
}

export const authorizerSchema = authorizerFields.superRefine((input, context) => {
  if (input.type !== 'COGNITO_USER_POOLS' && !input.functionArn) {
    context.addIssue({
      code: 'custom',
      path: ['functionArn'],
      message: 'Choose a Lambda function',
    });
  }
  if (input.type === 'COGNITO_USER_POOLS' && input.providerArns.length === 0) {
    context.addIssue({
      code: 'custom',
      path: ['providerArns'],
      message: 'Choose at least one Cognito user pool',
    });
  }
  checkIdentitySource(input, context);
});

/** Only the settings that change. */
export const updateAuthorizerSchema = authorizerFields
  .partial()
  .extend({
    loaded: z
      .object({ providerArns: z.array(z.string()), identitySource: z.string().nullable() })
      .partial()
      .optional(),
  })
  .superRefine(checkIdentitySource);

export const testAuthorizerSchema = z.object({
  headers: z.record(z.string().min(1), z.string()),
  pathWithQueryString: z.string().optional(),
  stageVariables: z.record(z.string().min(1), z.string()),
});
