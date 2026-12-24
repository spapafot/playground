import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { lambdaArn } from '../common-schemas.js';
import type { HttpAuthorizersService } from './http-authorizers-service.js';

const MAX_NAME_LENGTH = 128;
const MAX_TTL_SECONDS = 3600;
const MAX_IDENTITY_SOURCES = 10;
const MAX_AUDIENCES = 50;
const MAX_SCOPES = 50;
const NAME_PATTERN = /^[\w-]+$/;
/** JWT authorizers read the token from one header or query string parameter. */
const JWT_IDENTITY_PATTERN = /^\$request\.(header|querystring)\.[\w-]+$/;
const REQUEST_IDENTITY_PATTERN =
  /^\$(request\.(header|querystring)\.[\w-]+|context\.[\w.]+|stageVariables\.\w+)$/;
const HTTPS_URL_PATTERN = /^https:\/\/[^\s]+$/;
const SCOPE_PATTERN = /^\S+$/;

export const HTTP_AUTHORIZERS_BASE_PATH = '/http-apis/:apiId/authorizers';
export const HTTP_ROUTE_AUTHORIZATION_PATH = '/http-apis/:apiId/routes/:routeId/authorization';

const authorizerName = z
  .string()
  .trim()
  .min(1)
  .max(MAX_NAME_LENGTH)
  .regex(NAME_PATTERN, 'Names use letters, numbers, - and _');

const jwtAuthorizerSchema = z.object({
  name: authorizerName,
  identitySource: z
    .string()
    .regex(JWT_IDENTITY_PATTERN, 'Use $request.header.<name> or $request.querystring.<name>'),
  issuer: z.string().regex(HTTPS_URL_PATTERN, 'Enter an https:// issuer URL'),
  audiences: z.array(z.string().trim().min(1)).min(1).max(MAX_AUDIENCES),
});

const lambdaAuthorizerSchema = z.object({
  name: authorizerName,
  functionArn: lambdaArn,
  grantPermission: z.boolean(),
  payloadFormatVersion: z.enum(['1.0', '2.0']),
  simpleResponses: z.boolean(),
  identitySources: z
    .array(z.string().regex(REQUEST_IDENTITY_PATTERN, 'Enter an identity source expression'))
    .max(MAX_IDENTITY_SOURCES),
  resultTtlInSeconds: z.number().int().min(0).max(MAX_TTL_SECONDS),
});

type LambdaSettings = Partial<z.infer<typeof lambdaAuthorizerSchema>>;

/** Both checks pass when the input holds only one of the two settings. */
function hasSourceForCaching({ resultTtlInSeconds, identitySources }: LambdaSettings): boolean {
  return !resultTtlInSeconds || identitySources?.length !== 0;
}

function allowsSimpleResponses({ simpleResponses, payloadFormatVersion }: LambdaSettings): boolean {
  return !simpleResponses || payloadFormatVersion !== '1.0';
}

const CACHING_ISSUE = {
  message: 'Caching needs at least one identity source',
  path: ['identitySources'],
};
const SIMPLE_RESPONSES_ISSUE = {
  message: 'Simple responses need payload format 2.0',
  path: ['simpleResponses'],
};

export const httpAuthorizerSchema = z.discriminatedUnion('type', [
  jwtAuthorizerSchema.extend({ type: z.literal('JWT') }),
  lambdaAuthorizerSchema
    .extend({ type: z.literal('REQUEST') })
    .refine(hasSourceForCaching, CACHING_ISSUE)
    .refine(allowsSimpleResponses, SIMPLE_RESPONSES_ISSUE),
]);

/** Only the settings that change. */
export const updateHttpAuthorizerSchema = jwtAuthorizerSchema
  .extend(lambdaAuthorizerSchema.shape)
  .partial()
  .extend({
    loaded: z
      .object({ audiences: z.array(z.string()), identitySources: z.array(z.string()) })
      .partial()
      .optional(),
  })
  .refine(hasSourceForCaching, CACHING_ISSUE)
  .refine(allowsSimpleResponses, SIMPLE_RESPONSES_ISSUE);

export const routeAuthorizationSchema = z
  .object({
    authorizationType: z.enum(['NONE', 'AWS_IAM', 'JWT', 'CUSTOM']),
    authorizerId: z.string().min(1).nullable(),
    scopes: z.array(z.string().regex(SCOPE_PATTERN)).max(MAX_SCOPES),
    loaded: z
      .object({
        authorizationType: z.string(),
        authorizerId: z.string().nullable(),
        scopes: z.array(z.string()),
      })
      .optional(),
  })
  .refine(
    (input) =>
      (input.authorizationType !== 'JWT' && input.authorizationType !== 'CUSTOM') ||
      input.authorizerId !== null,
    { message: 'Choose an authorizer', path: ['authorizerId'] },
  );

const authorizerParams = z.object({ apiId: z.string().min(1), authorizerId: z.string().min(1) });
const routeParams = z.object({ apiId: z.string().min(1), routeId: z.string().min(1) });

export function createHttpAuthorizerRoutes(service: HttpAuthorizersService) {
  return new Hono()
    .get('/', async (context) =>
      context.json({
        authorizers: await service.listAuthorizers(context.req.param('apiId') ?? ''),
      }),
    )
    .post('/', validate('json', httpAuthorizerSchema), async (context) => {
      const authorizer = await service.createAuthorizer(
        context.req.param('apiId') ?? '',
        context.req.valid('json'),
      );
      return context.json({ authorizer }, 201);
    })
    .get('/:authorizerId', validate('param', authorizerParams), async (context) => {
      const { apiId, authorizerId } = context.req.valid('param');
      return context.json({ authorizer: await service.getAuthorizer(apiId, authorizerId) });
    })
    .put(
      '/:authorizerId',
      validate('param', authorizerParams),
      validate('json', updateHttpAuthorizerSchema),
      async (context) => {
        const { apiId, authorizerId } = context.req.valid('param');
        const authorizer = await service.updateAuthorizer(
          apiId,
          authorizerId,
          context.req.valid('json'),
        );
        return context.json({ authorizer });
      },
    )
    .delete('/:authorizerId', validate('param', authorizerParams), async (context) => {
      const { apiId, authorizerId } = context.req.valid('param');
      await service.deleteAuthorizer(apiId, authorizerId);
      return context.body(null, 204);
    });
}

export function createRouteAuthorizationRoutes(service: HttpAuthorizersService) {
  return new Hono().put(
    '/',
    validate('param', routeParams),
    validate('json', routeAuthorizationSchema),
    async (context) => {
      const { apiId, routeId } = context.req.valid('param');
      const route = await service.setRouteAuthorization(apiId, routeId, context.req.valid('json'));
      return context.json({ route });
    },
  );
}
