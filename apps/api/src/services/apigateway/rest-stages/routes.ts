import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { restStageName } from '../rest-apis/schemas.js';
import type { RestStagesService } from './rest-stages-service.js';

const MAX_DESCRIPTION_LENGTH = 1024;
const MAX_VARIABLE_NAME_LENGTH = 64;
const MAX_VARIABLE_VALUE_LENGTH = 512;
const MAX_PERCENT = 100;
/** API Gateway's own rules for stage variables. */
const VARIABLE_NAME_PATTERN = /^[A-Za-z0-9_]+$/;
const VARIABLE_VALUE_PATTERN = /^[A-Za-z0-9\-._~:/?#&=, ]+$/;
const LOG_DESTINATION_PATTERN = /^arn:aws[a-z-]*:(logs|firehose):[a-z0-9-]+:\d{12}:.+$/;
const WEB_ACL_PATTERN = /^arn:aws[a-z-]*:wafv2:[a-z0-9-]+:\d{12}:regional\/webacl\/[^/]+\/[^/]+$/;
const REQUEST_ID_VARIABLES = ['$context.requestId', '$context.extendedRequestId'];
const ID_PATTERN = /^[A-Za-z0-9]+$/;

export const REST_STAGES_BASE_PATH = '/rest-apis/:apiId/stages';
export const REST_DEPLOYMENTS_BASE_PATH = '/rest-apis/:apiId/deployments';

const variableName = z
  .string()
  .max(MAX_VARIABLE_NAME_LENGTH)
  .regex(VARIABLE_NAME_PATTERN, 'Variable names use letters, numbers and _');
const variableValue = z
  .string()
  .max(MAX_VARIABLE_VALUE_LENGTH)
  .regex(VARIABLE_VALUE_PATTERN, 'Variable values use letters, numbers, spaces and -._~:/?#&=,');
const variablesSchema = z.record(variableName, variableValue);
/** A value for each new or changed variable, null for each removed one. */
const variableChangesSchema = z.record(variableName, variableValue.nullable());

export const createStageSchema = z.object({
  stageName: restStageName,
  deploymentId: z.string().regex(ID_PATTERN, 'Choose a deployment'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH),
  variables: variablesSchema,
});

/** Only the settings that change, also inside the groups. Null turns a group off. */
export const stageSettingsSchema = z.object({
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  tracingEnabled: z.boolean().optional(),
  clientCertificateId: z.string().regex(ID_PATTERN).nullable().optional(),
  webAclArn: z.string().regex(WEB_ACL_PATTERN, 'Choose a regional web ACL').nullable().optional(),
  logging: z
    .object({
      level: z.enum(['OFF', 'ERROR', 'INFO']),
      dataTrace: z.boolean(),
      detailedMetrics: z.boolean(),
    })
    .partial()
    .optional(),
  throttling: z
    .object({ rateLimit: z.number().min(0), burstLimit: z.number().int().min(0) })
    .partial()
    .nullable()
    .optional(),
  accessLog: z
    .object({
      destinationArn: z
        .string()
        .regex(LOG_DESTINATION_PATTERN, 'Enter a CloudWatch Logs log group or Firehose ARN'),
      format: z
        .string()
        .refine(
          (format) => REQUEST_ID_VARIABLES.some((variable) => format.includes(variable)),
          'The format must include $context.requestId or $context.extendedRequestId',
        ),
    })
    .partial()
    .nullable()
    .optional(),
  loaded: z.object({ throttling: z.boolean(), accessLog: z.boolean() }).partial().optional(),
});

export const newCanarySchema = z.object({
  percentTraffic: z.number().min(0).max(MAX_PERCENT),
  stageVariableOverrides: variablesSchema,
  useStageCache: z.boolean(),
});

/** Only the settings that change. */
export const canarySchema = newCanarySchema
  .extend({ stageVariableOverrides: variableChangesSchema })
  .partial();

const stageParams = z.object({ apiId: z.string().min(1), stageName: z.string().min(1) });
const deploymentParams = z.object({ apiId: z.string().min(1), deploymentId: z.string().min(1) });

/** Stage settings, variables, canary and the stage's deployment. */
export function createRestStageRoutes(service: RestStagesService) {
  return new Hono()
    .post('/', validate('json', createStageSchema), async (context) => {
      const stage = await service.createStage(
        context.req.param('apiId') ?? '',
        context.req.valid('json'),
      );
      return context.json({ stage }, 201);
    })
    .get('/:stageName', validate('param', stageParams), async (context) => {
      const { apiId, stageName } = context.req.valid('param');
      return context.json({ stage: await service.getStage(apiId, stageName) });
    })
    .put(
      '/:stageName/settings',
      validate('param', stageParams),
      validate('json', stageSettingsSchema),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const stage = await service.updateSettings(apiId, stageName, context.req.valid('json'));
        return context.json({ stage });
      },
    )
    .put(
      '/:stageName/variables',
      validate('param', stageParams),
      validate('json', z.object({ variables: variableChangesSchema })),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const { variables } = context.req.valid('json');
        return context.json({ stage: await service.updateVariables(apiId, stageName, variables) });
      },
    )
    .put(
      '/:stageName/deployment',
      validate('param', stageParams),
      validate('json', z.object({ deploymentId: z.string().regex(ID_PATTERN) })),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const { deploymentId } = context.req.valid('json');
        return context.json({
          stage: await service.changeDeployment(apiId, stageName, deploymentId),
        });
      },
    )
    .post(
      '/:stageName/canary',
      validate('param', stageParams),
      validate('json', newCanarySchema),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const stage = await service.createCanary(apiId, stageName, context.req.valid('json'));
        return context.json({ stage }, 201);
      },
    )
    .put(
      '/:stageName/canary',
      validate('param', stageParams),
      validate('json', canarySchema),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const stage = await service.updateCanary(apiId, stageName, context.req.valid('json'));
        return context.json({ stage });
      },
    )
    .delete('/:stageName/canary', validate('param', stageParams), async (context) => {
      const { apiId, stageName } = context.req.valid('param');
      return context.json({ stage: await service.deleteCanary(apiId, stageName) });
    })
    .post('/:stageName/canary/promote', validate('param', stageParams), async (context) => {
      const { apiId, stageName } = context.req.valid('param');
      return context.json({ stage: await service.promoteCanary(apiId, stageName) });
    })
    .post(
      '/:stageName/canary/deployments',
      validate('param', stageParams),
      validate('json', z.object({ description: z.string().max(MAX_DESCRIPTION_LENGTH) })),
      async (context) => {
        const { apiId, stageName } = context.req.valid('param');
        const deployment = await service.deployToCanary(
          apiId,
          stageName,
          context.req.valid('json').description,
        );
        return context.json({ deployment }, 201);
      },
    );
}

/** Deployment history: the API's deployments and the stages that serve them. */
export function createRestDeploymentRoutes(service: RestStagesService) {
  return new Hono()
    .get('/', async (context) =>
      context.json({
        deployments: await service.listDeployments(context.req.param('apiId') ?? ''),
      }),
    )
    .delete('/:deploymentId', validate('param', deploymentParams), async (context) => {
      const { apiId, deploymentId } = context.req.valid('param');
      await service.deleteDeployment(apiId, deploymentId);
      return context.body(null, 204);
    });
}
