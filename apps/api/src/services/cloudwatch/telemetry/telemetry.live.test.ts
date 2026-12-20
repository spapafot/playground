import { afterAll, expect, it } from 'vitest';
import { describeLive, liveApp, uniqueName } from '../../../test/live-emulator.js';
import type { ResourceTelemetry, TelemetryEvaluation } from './telemetry-config-service.js';
import type { TelemetryPipelineDetail } from './telemetry-pipelines-service.js';
import type { TelemetryRuleDetail } from './telemetry-rules-service.js';
import type { OTelEnrichment, TelemetryEnrichment } from './telemetry-setup-service.js';

const HTTP_CREATED = 201;
const HTTP_NO_CONTENT = 204;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;
const BASE_PATH = '/api/cloudwatch/telemetry';
const PIPELINE_CONFIGURATION =
  'pipeline:\n  source:\n    http: {}\n  sink:\n    - cloudwatch_logs: {}\n';

const app = liveApp();
const createdRules: string[] = [];
const createdPipelines: string[] = [];

function sendJson(path: string, method: string, body: unknown) {
  return app.request(`${BASE_PATH}${path}`, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

async function readJson<Body>(response: Response): Promise<Body> {
  return (await response.json()) as Body;
}

/** Pipeline names: lowercase letters, numbers and hyphens, 3 to 28 characters. */
function pipelineName(): string {
  return uniqueName('lc-cw-in').toLowerCase().slice(0, 28);
}

afterAll(async () => {
  await Promise.all([
    ...createdRules.map((name) => app.request(`${BASE_PATH}/rules/${name}`, { method: 'DELETE' })),
    ...createdPipelines.map((name) =>
      app.request(`${BASE_PATH}/pipelines/${name}`, { method: 'DELETE' }),
    ),
  ]);
});

describeLive('CloudWatch Ingestion and Setup against the emulator', () => {
  it('should create, read, edit and delete an enablement rule', async () => {
    // Arrange
    const name = uniqueName('lc-cw-in');
    const settings = {
      resourceType: 'AWS::EC2::VPC',
      telemetryType: 'Logs',
      sourceTypes: ['VPC_FLOW_LOGS'],
      destination: {
        logGroupPattern: '/aws/vpc/<resourceId>',
        retentionInDays: 7,
        vpcFlowLogs: { trafficType: 'ALL', maxAggregationInterval: 600 },
      },
      selectionCriteria: '',
    };

    // Act
    const created = await sendJson('/rules', 'POST', { ...settings, name });
    createdRules.push(name);
    const duplicate = await sendJson('/rules', 'POST', { ...settings, name });
    const edited = await sendJson(`/rules/${name}`, 'PUT', {
      ...settings,
      destination: { ...settings.destination, retentionInDays: 30, vpcFlowLogs: null },
    });
    const list = await readJson<{ rules: { name: string }[] }>(
      await app.request(`${BASE_PATH}/rules`),
    );
    const deleted = await app.request(`${BASE_PATH}/rules/${name}`, { method: 'DELETE' });
    const missing = await app.request(`${BASE_PATH}/rules/${name}`);

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect((await readJson<{ rule: TelemetryRuleDetail }>(created)).rule.settings).toEqual(
      settings,
    );
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    const { rule } = await readJson<{ rule: TelemetryRuleDetail }>(edited);
    expect(rule.settings.destination).toEqual({
      logGroupPattern: '/aws/vpc/<resourceId>',
      retentionInDays: 30,
      vpcFlowLogs: null,
    });
    expect(list.rules.map((item) => item.name)).toContain(name);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(missing.status).toBe(HTTP_NOT_FOUND);
  });

  it('should create, edit and delete a pipeline and refuse a defective configuration', async () => {
    // Arrange
    const name = pipelineName();
    const refusedName = pipelineName();

    // Act
    const refused = await sendJson('/pipelines', 'POST', {
      name: refusedName,
      configuration: 'a: 1',
    });
    const afterRefusal = await app.request(`${BASE_PATH}/pipelines/${refusedName}`);
    const created = await sendJson('/pipelines', 'POST', {
      name,
      configuration: PIPELINE_CONFIGURATION,
    });
    createdPipelines.push(name);
    const duplicate = await sendJson('/pipelines', 'POST', {
      name,
      configuration: PIPELINE_CONFIGURATION,
    });
    const edited = await sendJson(`/pipelines/${name}`, 'PUT', {
      configuration: PIPELINE_CONFIGURATION.replace('http: {}', 'http: { path: /logs }'),
    });
    const validation = await sendJson('/pipeline-validations', 'POST', { configuration: 'a: 1' });
    const deleted = await app.request(`${BASE_PATH}/pipelines/${name}`, { method: 'DELETE' });

    // Assert
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(afterRefusal.status).toBe(HTTP_NOT_FOUND);
    expect(created.status).toBe(HTTP_CREATED);
    const { pipeline } = await readJson<{ pipeline: TelemetryPipelineDetail }>(created);
    expect(pipeline).toMatchObject({ name, sources: ['http'], sinks: ['cloudwatch_logs'] });
    expect(duplicate.status).toBe(HTTP_CONFLICT);
    const editedPipeline = (await readJson<{ pipeline: TelemetryPipelineDetail }>(edited)).pipeline;
    expect(editedPipeline.configuration).toContain('path: /logs');
    const { errors } = await readJson<{ errors: { message: string }[] }>(validation);
    expect(errors.length).toBeGreaterThan(0);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
  });

  it('should turn telemetry evaluation on and list the resources it reports on', async () => {
    // Act
    const started = await sendJson('/evaluation', 'PUT', { running: true });
    const resources = await readJson<{ resources: ResourceTelemetry[] }>(
      await app.request(`${BASE_PATH}/resources`),
    );
    const stopped = await sendJson('/evaluation', 'PUT', { running: false });

    // Assert
    const { evaluation } = await readJson<{ evaluation: TelemetryEvaluation }>(started);
    expect(['STARTING', 'RUNNING']).toContain(evaluation.status);
    expect(resources.resources.some((item) => item.resourceType === 'AWS::EC2::VPC')).toBe(true);
    const stoppedStatus = (await readJson<{ evaluation: TelemetryEvaluation }>(stopped)).evaluation;
    expect(['STOPPING', 'STOPPED']).toContain(stoppedStatus.status);
  });

  it('should turn resource tags for telemetry and OTel enrichment on and off', async () => {
    // Act
    const tagsOn = await sendJson('/enrichment', 'PUT', { running: true });
    const tagsOff = await sendJson('/enrichment', 'PUT', { running: false });
    const otelOn = await sendJson('/otel-enrichment', 'PUT', {
      running: true,
      enableTagEnrichment: false,
      includeFilters: [{ namespace: 'AWS/EC2', metricNames: ['CPUUtilization'] }],
      excludeFilters: [],
    });
    const otelEdited = await sendJson('/otel-enrichment', 'PUT', {
      running: true,
      enableTagEnrichment: true,
      includeFilters: [],
      excludeFilters: [{ namespace: 'AWS/Lambda', metricNames: [] }],
    });
    const otelOff = await sendJson('/otel-enrichment', 'PUT', { running: false });

    // Assert
    expect((await readJson<{ enrichment: TelemetryEnrichment }>(tagsOn)).enrichment.status).toBe(
      'Running',
    );
    expect((await readJson<{ enrichment: TelemetryEnrichment }>(tagsOff)).enrichment).toEqual({
      status: 'Stopped',
      resourceExplorerViewArn: null,
    });
    expect(
      (await readJson<{ otelEnrichment: OTelEnrichment }>(otelOn)).otelEnrichment,
    ).toMatchObject({
      status: 'Running',
      enableTagEnrichment: false,
      includeFilters: [{ namespace: 'AWS/EC2', metricNames: ['CPUUtilization'] }],
    });
    expect(
      (await readJson<{ otelEnrichment: OTelEnrichment }>(otelEdited)).otelEnrichment,
    ).toMatchObject({
      status: 'Running',
      enableTagEnrichment: true,
      includeFilters: [],
      excludeFilters: [{ namespace: 'AWS/Lambda', metricNames: [] }],
    });
    expect(
      (await readJson<{ otelEnrichment: OTelEnrichment }>(otelOff)).otelEnrichment.status,
    ).toBe('Stopped');
  });
});
