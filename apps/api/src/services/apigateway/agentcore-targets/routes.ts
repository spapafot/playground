import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import type { AgentCoreTargetsService } from './agentcore-targets-service.js';

const MAX_DESCRIPTION_LENGTH = 200;
const MAX_TOOL_FILTERS = 50;
const MAX_PATH_LENGTH = 1024;
// AgentCore's target name rule: letters and numbers, single hyphens between them
const TARGET_NAME_PATTERN = /^([0-9a-zA-Z][-]?){1,100}$/;
const REST_API_METHODS = ['GET', 'DELETE', 'HEAD', 'OPTIONS', 'PATCH', 'PUT', 'POST'] as const;

const toolFilterSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(MAX_PATH_LENGTH)
    .regex(/^\//, 'A tool filter path starts with /, such as /pets or /pets/*'),
  methods: z.array(z.enum(REST_API_METHODS)).min(1, 'Choose at least one method'),
});

const createTargetSchema = z.object({
  gatewayId: z.string().min(1),
  name: z
    .string()
    .regex(TARGET_NAME_PATTERN, 'Target names use letters, numbers and single hyphens'),
  description: z.string().max(MAX_DESCRIPTION_LENGTH).optional(),
  restApiId: z.string().min(1),
  stage: z.string().min(1),
  toolFilters: z.array(toolFilterSchema).min(1).max(MAX_TOOL_FILTERS),
});

/** AgentCore targets (/agentcore-targets): REST API stages that AgentCore gateways serve as tools. */
export function createAgentCoreTargetRoutes(service: AgentCoreTargetsService) {
  return new Hono()
    .get('/', async (context) => context.json({ targets: await service.listTargets() }))
    .get('/gateways', async (context) => context.json({ gateways: await service.listGateways() }))
    .post('/', validate('json', createTargetSchema), async (context) => {
      const target = await service.createTarget(context.req.valid('json'));
      return context.json({ target }, 201);
    })
    .delete('/:gatewayId/:targetId', async (context) => {
      await service.deleteTarget(context.req.param('gatewayId'), context.req.param('targetId'));
      return context.body(null, 204);
    });
}
