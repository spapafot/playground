import {
  CreateTelemetryRuleCommand,
  GetTelemetryRuleCommand,
  ObservabilityAdminClient,
} from '@aws-sdk/client-observabilityadmin';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../../config.js';
import { ClientFactory } from '../../../emulator/client-factory.js';
import { EmulatorConnection } from '../../../emulator/connection.js';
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

const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1234abcd-12ab-34cd-56ef-1234567890ab';
const NO_DELIVERY_SETTINGS = {
  allowFieldUpdates: false,
  logTypes: [],
  loadBalancerLogging: null,
  wafLogging: null,
  cloudTrailEventSelectors: null,
  mskEnhancedMonitoring: null,
};
const TEST_CONFIGURATION =
  'pipeline:\n  source:\n    http: {}\n  processor:\n    - parse_json: {}\n' +
  '    - add_entries:\n        entries:\n          - key: env\n            value: test\n' +
  '  sink:\n    - cloudwatch_logs: {}\n';
const PIPELINE_ACTIVE_TIMEOUT_MS = 10_000;
const POLL_INTERVAL_MS = 250;

const app = liveApp();
const config = loadConfig();
const getObservabilityAdmin = new ClientFactory(config, new EmulatorConnection(config)).provider(
  'telemetry-live',
  (base) => new ObservabilityAdminClient(base),
);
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

async function waitForActivePipeline(name: string): Promise<void> {
  const deadline = Date.now() + PIPELINE_ACTIVE_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const { pipeline } = await readJson<{ pipeline: TelemetryPipelineDetail }>(
      await app.request(`${BASE_PATH}/pipelines/${name}`),
    );
    if (pipeline.status === 'ACTIVE') return;
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`Pipeline ${name} did not become active`);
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
        kmsKeyArn: '',
        vpcFlowLogs: {
          trafficType: 'ALL',
          maxAggregationInterval: 600,
          logFormat: '',
          tagFields: [],
        },
      },
      selectionCriteria: '',
      ...NO_DELIVERY_SETTINGS,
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
      kmsKeyArn: '',
      vpcFlowLogs: null,
    });
    expect(list.rules.map((item) => item.name)).toContain(name);
    expect(deleted.status).toBe(HTTP_NO_CONTENT);
    expect(missing.status).toBe(HTTP_NOT_FOUND);
  });

  it.each([
    {
      resourceType: 'AWS::EC2::VPC',
      telemetryType: 'Logs',
      sourceTypes: ['VPC_FLOW_LOGS'],
      destination: {
        logGroupPattern: '',
        retentionInDays: null,
        kmsKeyArn: KMS_KEY_ARN,
        vpcFlowLogs: {
          trafficType: 'REJECT',
          maxAggregationInterval: 60,
          logFormat: '${version} ${instance-tag} ${interface-tag} ${interface-tag-2}',
          tagFields: [
            { resourceType: 'instance', tagKeys: ['Name'] },
            { resourceType: 'network-interface', tagKeys: ['team', 'env'] },
          ],
        },
      },
      allowFieldUpdates: true,
    },
    {
      resourceType: 'AWS::CloudTrail',
      telemetryType: 'Logs',
      cloudTrailEventSelectors: [
        {
          Name: 'Management',
          FieldSelectors: [{ Field: 'eventCategory', Equals: ['Management'] }],
        },
      ],
    },
    {
      resourceType: 'AWS::ElasticLoadBalancingV2::LoadBalancer',
      telemetryType: 'Logs',
      logTypes: ['ALB_ACCESS_LOGS', 'ALB_HEALTH_CHECK_LOGS'],
      loadBalancerLogging: { outputFormat: 'plain', fieldDelimiter: '|' },
    },
    {
      resourceType: 'AWS::WAFv2::WebACL',
      telemetryType: 'Logs',
      wafLogging: {
        redactedFields: { uriPath: true, queryString: true, method: false, headers: ['cookie'] },
        loggingFilter: {
          defaultBehavior: 'DROP',
          filters: [
            { behavior: 'KEEP', requirement: 'MEETS_ANY', actions: ['BLOCK'], labels: ['a:b'] },
          ],
        },
      },
    },
    {
      resourceType: 'AWS::MSK::Cluster',
      telemetryType: 'Metrics',
      mskEnhancedMonitoring: 'PER_BROKER',
    },
  ])('should store and return the $resourceType delivery settings', async (changes) => {
    // Arrange
    const name = uniqueName('lc-cw-in');
    const settings = {
      sourceTypes: [],
      destination: null,
      selectionCriteria: '',
      ...NO_DELIVERY_SETTINGS,
      ...changes,
    };

    // Act
    const created = await sendJson('/rules', 'POST', { ...settings, name });
    createdRules.push(name);
    const read = await app.request(`${BASE_PATH}/rules/${name}`);

    // Assert
    expect(created.status).toBe(HTTP_CREATED);
    expect((await readJson<{ rule: TelemetryRuleDetail }>(read)).rule.settings).toEqual(settings);
  });

  it('should save another type without the settings that the old one got meanwhile', async () => {
    // Arrange: somebody else sets the retention and the key while the form is open
    const name = uniqueName('lc-eve-type');
    const loaded = {
      resourceType: 'AWS::WAFv2::WebACL',
      telemetryType: 'Logs',
      sourceTypes: [],
      destination: { logGroupPattern: '', retentionInDays: 7, kmsKeyArn: '', vpcFlowLogs: null },
      selectionCriteria: '',
      ...NO_DELIVERY_SETTINGS,
    } satisfies TelemetryRuleDetail['settings'];
    const reopened = {
      ...loaded,
      destination: { ...loaded.destination, retentionInDays: 30, kmsKeyArn: KMS_KEY_ARN },
      selectionCriteria: "ResourceTags.env = 'prod'",
    };
    const edited = {
      ...loaded,
      resourceType: 'AWS::EC2::VPC',
      sourceTypes: ['VPC_FLOW_LOGS'],
      destination: {
        ...loaded.destination,
        vpcFlowLogs: {
          trafficType: 'REJECT',
          maxAggregationInterval: 60,
          logFormat: '',
          tagFields: [],
        },
      },
    };
    const created = await sendJson('/rules', 'POST', { name, ...reopened });
    createdRules.push(name);
    const read = async () =>
      (
        await readJson<{ rule: TelemetryRuleDetail }>(
          await app.request(`${BASE_PATH}/rules/${name}`),
        )
      ).rule.settings;
    const before = await read();

    // Act
    const refused = await sendJson(`/rules/${name}`, 'PUT', { ...edited, loaded });
    const afterRefusal = await read();
    const saved = await sendJson(`/rules/${name}`, 'PUT', { ...edited, loaded: before });

    // Assert
    expect([created, refused, saved].map(({ status }) => status)).toEqual([
      HTTP_CREATED,
      HTTP_CONFLICT,
      200,
    ]);
    expect(afterRefusal).toEqual(before);
    expect(await read()).toEqual(edited);
  });

  it('should change only the retention and keep what the form does not show', async () => {
    // Arrange
    const name = uniqueName('lc-eve-rule');
    const settings = {
      resourceType: 'AWS::WAFv2::WebACL',
      telemetryType: 'Logs',
      sourceTypes: [],
      destination: {
        logGroupPattern: '',
        retentionInDays: 7,
        kmsKeyArn: '',
        vpcFlowLogs: null,
      },
      selectionCriteria: '',
      ...NO_DELIVERY_SETTINGS,
      wafLogging: {
        redactedFields: { uriPath: false, queryString: true, method: false, headers: [] },
        loggingFilter: null,
      },
    } satisfies TelemetryRuleDetail['settings'];
    await getObservabilityAdmin().send(
      new CreateTelemetryRuleCommand({
        RuleName: name,
        Rule: {
          ResourceType: 'AWS::WAFv2::WebACL',
          TelemetryType: 'Logs',
          Regions: ['us-east-1'],
          SelectionCriteria: "ResourceTags.env = 'prod'",
          DestinationConfiguration: {
            DestinationType: 'cloud-watch-logs',
            KmsKeyArn: KMS_KEY_ARN,
            RetentionInDays: 7,
            WAFLoggingParameters: { LogType: 'WAF_LOGS', RedactedFields: [{ QueryString: '' }] },
          },
        },
      }),
    );
    createdRules.push(name);
    const readStored = async () =>
      (await getObservabilityAdmin().send(new GetTelemetryRuleCommand({ RuleIdentifier: name })))
        .TelemetryRule;
    const before = await readStored();

    // Act: the page was opened before the key and the selection criteria were set
    const saved = await sendJson(`/rules/${name}`, 'PUT', {
      ...settings,
      destination: { ...settings.destination, retentionInDays: 30 },
      loaded: settings,
    });

    // Assert
    expect(saved.status).toBe(200);
    expect(await readStored()).toEqual({
      ...before,
      DestinationConfiguration: { ...before?.DestinationConfiguration, RetentionInDays: 30 },
    });
  });

  it('should test sample records against a configuration and refresh an active pipeline', async () => {
    // Arrange
    const name = pipelineName();

    // Act
    const tested = await sendJson('/pipeline-tests', 'POST', {
      configuration: TEST_CONFIGURATION,
      recordFormat: 'STRING',
      signalType: 'LOG',
      records: ['{"a":1}', 'not json'],
    });
    await sendJson('/pipelines', 'POST', { name, configuration: TEST_CONFIGURATION });
    createdPipelines.push(name);
    const whileCreating = await app.request(`${BASE_PATH}/pipelines/${name}/refresh`, {
      method: 'POST',
    });
    await waitForActivePipeline(name);
    const refreshed = await app.request(`${BASE_PATH}/pipelines/${name}/refresh`, {
      method: 'POST',
    });
    const pipeline = await readJson<{ pipeline: TelemetryPipelineDetail }>(
      await app.request(`${BASE_PATH}/pipelines/${name}`),
    );

    // Assert
    const { results } = await readJson<{
      results: { record: { data: string } | null; error: string | null }[];
    }>(tested);
    expect(results[0]?.record?.data).toBe('{"a":1,"env":"test"}');
    expect(results[1]?.record).toBeNull();
    expect(results[1]?.error).toContain('parse_json');
    expect(whileCreating.status).toBe(HTTP_CONFLICT);
    expect(refreshed.status).toBe(HTTP_NO_CONTENT);
    expect(pipeline.pipeline.lastRefreshed).not.toBeNull();
    expect(pipeline.pipeline.sourceProgress?.total).toBe(1);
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
    const { pipeline } = await readJson<{ pipeline: TelemetryPipelineDetail }>(created);
    const duplicate = await sendJson('/pipelines', 'POST', {
      name,
      configuration: PIPELINE_CONFIGURATION,
    });
    const edited = await sendJson(`/pipelines/${name}`, 'PUT', {
      configuration: PIPELINE_CONFIGURATION.replace('http: {}', 'http: { path: /logs }'),
      loaded: pipeline.configuration,
    });
    const outdated = await sendJson(`/pipelines/${name}`, 'PUT', {
      configuration: PIPELINE_CONFIGURATION,
      loaded: pipeline.configuration,
    });
    const validation = await sendJson('/pipeline-validations', 'POST', { configuration: 'a: 1' });
    const deleted = await app.request(`${BASE_PATH}/pipelines/${name}`, { method: 'DELETE' });

    // Assert
    expect(refused.status).toBe(HTTP_BAD_REQUEST);
    expect(afterRefusal.status).toBe(HTTP_NOT_FOUND);
    expect(created.status).toBe(HTTP_CREATED);
    expect(outdated.status).toBe(HTTP_CONFLICT);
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
    const otelRefused = await sendJson('/otel-enrichment', 'PUT', {
      running: true,
      enableTagEnrichment: false,
      loaded: {
        status: 'Running',
        enableTagEnrichment: false,
        includeFilters: [{ namespace: 'AWS/EC2', metricNames: ['CPUUtilization'] }],
        excludeFilters: [],
      },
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
    expect(otelRefused.status).toBe(HTTP_CONFLICT);
    expect(
      (await readJson<{ otelEnrichment: OTelEnrichment }>(otelOff)).otelEnrichment.status,
    ).toBe('Stopped');
  });
});
