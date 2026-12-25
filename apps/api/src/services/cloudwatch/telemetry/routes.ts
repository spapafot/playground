import { Hono } from 'hono';
import { validate } from '../../../validation.js';
import type { TelemetryConfigService } from './telemetry-config-service.js';
import type { TelemetryPipelinesService } from './telemetry-pipelines-service.js';
import type { TelemetryRulesService } from './telemetry-rules-service.js';
import {
  createPipelineSchema,
  createTelemetryRuleSchema,
  otelEnrichmentSchema,
  pipelineConfigurationSchema,
  pipelineTestSchema,
  runningSchema,
  updatePipelineSchema,
  updateTelemetryRuleSchema,
} from './telemetry-schemas.js';
import type { TelemetrySetupService } from './telemetry-setup-service.js';

export interface TelemetryServices {
  config: TelemetryConfigService;
  rules: TelemetryRulesService;
  pipelines: TelemetryPipelinesService;
  setup: TelemetrySetupService;
}

/** Ingestion (telemetry config, enablement rules, pipelines) and Setup, under /telemetry. */
export function createTelemetryRoutes({ config, rules, pipelines, setup }: TelemetryServices) {
  return (
    new Hono()
      .get('/telemetry/evaluation', async (context) =>
        context.json({ evaluation: await config.getEvaluation() }),
      )
      .put('/telemetry/evaluation', validate('json', runningSchema), async (context) =>
        context.json({ evaluation: await config.setEvaluation(context.req.valid('json').running) }),
      )
      .get('/telemetry/resources', async (context) =>
        context.json({ resources: await config.listResources() }),
      )
      .get('/telemetry/rules', async (context) => context.json({ rules: await rules.listRules() }))
      .post('/telemetry/rules', validate('json', createTelemetryRuleSchema), async (context) => {
        const { name, ...settings } = context.req.valid('json');
        return context.json({ rule: await rules.createRule(name, settings) }, 201);
      })
      .get('/telemetry/rules/:name', async (context) =>
        context.json({ rule: await rules.getRule(context.req.param('name')) }),
      )
      .put(
        '/telemetry/rules/:name',
        validate('json', updateTelemetryRuleSchema),
        async (context) => {
          const { loaded, ...settings } = context.req.valid('json');
          return context.json({
            rule: await rules.updateRule(context.req.param('name'), settings, loaded),
          });
        },
      )
      .delete('/telemetry/rules/:name', async (context) => {
        await rules.deleteRule(context.req.param('name'));
        return context.body(null, 204);
      })
      .get('/telemetry/pipelines', async (context) =>
        context.json({ pipelines: await pipelines.listPipelines() }),
      )
      .post('/telemetry/pipelines', validate('json', createPipelineSchema), async (context) => {
        const { name, configuration } = context.req.valid('json');
        return context.json({ pipeline: await pipelines.createPipeline(name, configuration) }, 201);
      })
      // Checks a configuration without creating anything, for the editor's "Validate" button
      .post(
        '/telemetry/pipeline-validations',
        validate('json', pipelineConfigurationSchema),
        async (context) =>
          context.json({
            errors: await pipelines.validateConfiguration(context.req.valid('json').configuration),
          }),
      )
      // Runs sample records through a configuration without creating anything, for "Test pipeline"
      .post('/telemetry/pipeline-tests', validate('json', pipelineTestSchema), async (context) =>
        context.json({ results: await pipelines.testPipeline(context.req.valid('json')) }),
      )
      .post('/telemetry/pipelines/:name/refresh', async (context) => {
        await pipelines.refreshPipeline(context.req.param('name'));
        return context.body(null, 204);
      })
      .get('/telemetry/pipelines/:name', async (context) =>
        context.json({ pipeline: await pipelines.getPipeline(context.req.param('name')) }),
      )
      .put(
        '/telemetry/pipelines/:name',
        validate('json', updatePipelineSchema),
        async (context) => {
          const { configuration, loaded } = context.req.valid('json');
          return context.json({
            pipeline: await pipelines.updatePipeline(
              context.req.param('name'),
              configuration,
              loaded,
            ),
          });
        },
      )
      .delete('/telemetry/pipelines/:name', async (context) => {
        await pipelines.deletePipeline(context.req.param('name'));
        return context.body(null, 204);
      })
      .get('/telemetry/enrichment', async (context) =>
        context.json({ enrichment: await setup.getTelemetryEnrichment() }),
      )
      .put('/telemetry/enrichment', validate('json', runningSchema), async (context) =>
        context.json({
          enrichment: await setup.setTelemetryEnrichment(context.req.valid('json').running),
        }),
      )
      .get('/telemetry/otel-enrichment', async (context) =>
        context.json({ otelEnrichment: await setup.getOTelEnrichment() }),
      )
      .put(
        '/telemetry/otel-enrichment',
        validate('json', otelEnrichmentSchema),
        async (context) => {
          const { running, loaded, ...settings } = context.req.valid('json');
          const otelEnrichment = running
            ? await setup.startOTelEnrichment(settings, loaded)
            : await setup.stopOTelEnrichment();
          return context.json({ otelEnrichment });
        },
      )
  );
}
