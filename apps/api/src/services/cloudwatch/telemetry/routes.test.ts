import { describe, expect, it, vi } from 'vitest';
import { createTelemetryRoutes, type TelemetryServices } from './routes.js';

const ruleSettings = {
  resourceType: 'AWS::EC2::VPC',
  telemetryType: 'Logs',
  sourceTypes: ['VPC_FLOW_LOGS'],
  destination: {
    logGroupPattern: '/aws/vpc',
    retentionInDays: 7,
    kmsKeyArn: '',
    vpcFlowLogs: null,
  },
  selectionCriteria: '',
  allowFieldUpdates: false,
  logTypes: [],
  loadBalancerLogging: null,
  wafLogging: null,
  cloudTrailEventSelectors: null,
  mskEnhancedMonitoring: null,
};

function createApp() {
  const services = {
    config: {
      getEvaluation: vi.fn(),
      setEvaluation: vi.fn().mockResolvedValue({ status: 'STARTING', failureReason: null }),
      listResources: vi.fn().mockResolvedValue([]),
    },
    rules: {
      listRules: vi.fn().mockResolvedValue([{ name: 'vpc-logs' }]),
      getRule: vi.fn(),
      createRule: vi.fn().mockResolvedValue({ name: 'vpc-logs' }),
      updateRule: vi.fn().mockResolvedValue({ name: 'vpc-logs' }),
      deleteRule: vi.fn().mockResolvedValue(undefined),
    },
    pipelines: {
      listPipelines: vi.fn(),
      getPipeline: vi.fn(),
      createPipeline: vi.fn().mockResolvedValue({ name: 'logs' }),
      updatePipeline: vi.fn(),
      deletePipeline: vi.fn(),
      validateConfiguration: vi.fn().mockResolvedValue([]),
      testPipeline: vi.fn().mockResolvedValue([]),
      refreshPipeline: vi.fn().mockResolvedValue(undefined),
    },
    setup: {
      getTelemetryEnrichment: vi.fn(),
      setTelemetryEnrichment: vi.fn(),
      getOTelEnrichment: vi.fn(),
      startOTelEnrichment: vi.fn().mockResolvedValue({ status: 'Running' }),
      stopOTelEnrichment: vi.fn().mockResolvedValue({ status: 'Stopped' }),
    },
  };
  const routes = createTelemetryRoutes(services as unknown as TelemetryServices);
  return { services, routes };
}

function send(
  routes: ReturnType<typeof createTelemetryRoutes>,
  path: string,
  method: string,
  body?: unknown,
) {
  return routes.request(path, {
    method,
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function errorMessage(response: Response): Promise<string> {
  return ((await response.json()) as { error: { message: string } }).error.message;
}

describe('telemetry routes', () => {
  it('should create a rule and answer 201', async () => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/rules', 'POST', {
      ...ruleSettings,
      name: 'vpc-logs',
    });

    // Assert
    expect(response.status).toBe(201);
    expect(services.rules.createRule).toHaveBeenCalledWith('vpc-logs', ruleSettings);
  });

  it.each([
    ['', 'Enter a rule name.'],
    ['bad name!', 'Rule names can contain only letters, numbers and the characters - _ . # /'],
  ])('should refuse the rule name "%s" with a plain message', async (name, message) => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/rules', 'POST', { ...ruleSettings, name });

    // Assert
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain(message);
    expect(services.rules.createRule).not.toHaveBeenCalled();
  });

  it('should let the user add the tag key that the opened rule has none for', async () => {
    // Arrange
    const { routes, services } = createApp();
    const settingsWith = (tagKeys: string[]) => ({
      ...ruleSettings,
      destination: {
        ...ruleSettings.destination,
        vpcFlowLogs: {
          trafficType: 'ALL',
          maxAggregationInterval: 600,
          logFormat: '${version} ${instance-tag}',
          tagFields: [{ resourceType: 'instance', tagKeys }],
        },
      },
    });
    const loaded = settingsWith(['']);

    // Act
    const refused = await send(routes, '/telemetry/rules', 'POST', { ...loaded, name: 'vpc-logs' });
    const saved = await send(routes, '/telemetry/rules/vpc-logs', 'PUT', {
      ...settingsWith(['Name']),
      loaded,
    });

    // Assert
    expect([refused.status, saved.status]).toEqual([400, 200]);
    expect(services.rules.updateRule).toHaveBeenCalledWith(
      'vpc-logs',
      settingsWith(['Name']),
      loaded,
    );
  });

  it('should refuse a retention period CloudWatch Logs does not have', async () => {
    // Arrange
    const { routes } = createApp();

    // Act
    const response = await send(routes, '/telemetry/rules/vpc-logs', 'PUT', {
      ...ruleSettings,
      destination: { ...ruleSettings.destination, retentionInDays: 8 },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain('Choose a retention period.');
  });

  it.each([
    [{ destination: { ...ruleSettings.destination, kmsKeyArn: 'alias/logs' } }, 'KMS key'],
    [
      {
        wafLogging: {
          redactedFields: { uriPath: false, queryString: false, method: false, headers: [] },
          loggingFilter: {
            defaultBehavior: 'KEEP',
            filters: [{ behavior: 'KEEP', requirement: 'MEETS_ALL', actions: [], labels: [] }],
          },
        },
      },
      'Choose a rule action or enter a label for each filter.',
    ],
    [{ cloudTrailEventSelectors: [{ FieldSelectors: [] }] }, 'at least one field selector'],
  ])('should refuse delivery settings the API would refuse (%#)', async (changes, message) => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/rules/vpc-logs', 'PUT', {
      ...ruleSettings,
      ...changes,
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain(message);
    expect(services.rules.updateRule).not.toHaveBeenCalled();
  });

  it('should test a pipeline with sample records and refuse a test without records', async () => {
    // Arrange
    const { routes, services } = createApp();
    const test = { configuration: 'pipeline: {}', recordFormat: 'STRING', signalType: 'LOG' };

    // Act
    const tested = await send(routes, '/telemetry/pipeline-tests', 'POST', {
      ...test,
      records: ['x'],
    });
    const empty = await send(routes, '/telemetry/pipeline-tests', 'POST', { ...test, records: [] });

    // Assert
    expect(tested.status).toBe(200);
    expect(services.pipelines.testPipeline).toHaveBeenCalledWith({ ...test, records: ['x'] });
    expect(empty.status).toBe(400);
    expect(await errorMessage(empty)).toContain('Enter at least one sample record.');
  });

  it('should refresh a pipeline and answer 204', async () => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/pipelines/logs/refresh', 'POST');

    // Assert
    expect(response.status).toBe(204);
    expect(services.pipelines.refreshPipeline).toHaveBeenCalledWith('logs');
  });

  it.each([
    ['ab', 'Pipeline names need at least 3 characters.'],
    ['Logs', 'Pipeline names start with a lowercase letter'],
  ])('should refuse the pipeline name "%s"', async (name, message) => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/pipelines', 'POST', {
      name,
      configuration: 'pipeline: {}',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(await errorMessage(response)).toContain(message);
    expect(services.pipelines.createPipeline).not.toHaveBeenCalled();
  });

  it('should validate a pipeline configuration without creating one', async () => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/pipeline-validations', 'POST', {
      configuration: 'pipeline: {}',
    });

    // Assert
    expect(await response.json()).toEqual({ errors: [] });
    expect(services.pipelines.validateConfiguration).toHaveBeenCalledWith('pipeline: {}');
  });

  it('should turn telemetry evaluation on', async () => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    const response = await send(routes, '/telemetry/evaluation', 'PUT', { running: true });

    // Assert
    expect(await response.json()).toEqual({
      evaluation: { status: 'STARTING', failureReason: null },
    });
    expect(services.config.setEvaluation).toHaveBeenCalledWith(true);
  });

  it('should start OTel enrichment with tag labels by default and stop it', async () => {
    // Arrange
    const { routes, services } = createApp();

    // Act
    await send(routes, '/telemetry/otel-enrichment', 'PUT', { running: true });
    await send(routes, '/telemetry/otel-enrichment', 'PUT', { running: false });

    // Assert
    expect(services.setup.startOTelEnrichment).toHaveBeenCalledWith(
      { enableTagEnrichment: true, includeFilters: [], excludeFilters: [] },
      undefined,
    );
    expect(services.setup.stopOTelEnrichment).toHaveBeenCalledOnce();
  });
});
