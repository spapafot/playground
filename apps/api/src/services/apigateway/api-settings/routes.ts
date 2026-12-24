import { Hono } from 'hono';
import { z } from 'zod';
import { validate } from '../../../validation.js';
import { apiName, ipAddressType } from '../common-schemas.js';
import type { ApiSettingsService } from './api-settings-service.js';

/** The largest minimum compression size API Gateway accepts, 10 MiB. */
const MAX_COMPRESSION_SIZE = 10485760;
const MAX_BINARY_MEDIA_TYPES = 50;
const MAX_DESCRIPTION_LENGTH = 1024;
const MEDIA_TYPE_PATTERN = /^[\w.+*-]+\/[\w.+*-]+$/;
const STAGE_NAME_PATTERN = /^(\$default|[\w-]+)$/;

const settingsBase = {
  name: apiName,
  /** An empty description removes the current one. */
  description: z.string().max(MAX_DESCRIPTION_LENGTH),
  ipAddressType,
  disableExecuteApiEndpoint: z.boolean(),
};

/** Both take only the settings that change. */
export const httpApiSettingsSchema = z.object(settingsBase).partial();

const restApiSettings = z.object({
  ...settingsBase,
  apiKeySource: z.enum(['HEADER', 'AUTHORIZER']),
  minimumCompressionSize: z.number().int().min(0).max(MAX_COMPRESSION_SIZE).nullable(),
  binaryMediaTypes: z
    .array(z.string().regex(MEDIA_TYPE_PATTERN, 'Enter a media type such as image/png'))
    .max(MAX_BINARY_MEDIA_TYPES)
    .refine((types) => new Set(types).size === types.length, 'Each media type once'),
});

export const restApiSettingsSchema = restApiSettings.partial().extend({
  loaded: z.object({ binaryMediaTypes: z.array(z.string()) }).optional(),
});

const exportQuery = z.object({
  outputType: z.enum(['JSON', 'YAML']),
  stageName: z.string().regex(STAGE_NAME_PATTERN).optional(),
  includeExtensions: z.enum(['true', 'false']),
});

const apiParams = z.object({ apiId: z.string().min(1) });

export function createApiSettingsRoutes(service: ApiSettingsService) {
  return new Hono()
    .put(
      '/http-apis/:apiId',
      validate('param', apiParams),
      validate('json', httpApiSettingsSchema),
      async (context) => {
        const { apiId } = context.req.valid('param');
        return context.json({ api: await service.updateHttpApi(apiId, context.req.valid('json')) });
      },
    )
    .get(
      '/http-apis/:apiId/export',
      validate('param', apiParams),
      validate('query', exportQuery),
      async (context) => {
        const { apiId } = context.req.valid('param');
        const query = context.req.valid('query');
        const definition = await service.exportHttpApi(apiId, {
          outputType: query.outputType,
          stageName: query.stageName,
          includeExtensions: query.includeExtensions === 'true',
        });
        return context.json({ definition });
      },
    )
    .put(
      '/rest-apis/:apiId/settings',
      validate('param', apiParams),
      validate('json', restApiSettingsSchema),
      async (context) => {
        const { apiId } = context.req.valid('param');
        const restApi = await service.updateRestApi(apiId, context.req.valid('json'));
        return context.json({ restApi });
      },
    );
}
