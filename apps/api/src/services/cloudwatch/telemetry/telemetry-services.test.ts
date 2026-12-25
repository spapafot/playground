import {
  CloudWatchClient,
  GetOTelEnrichmentCommand,
  StartOTelEnrichmentCommand,
  StopOTelEnrichmentCommand,
} from '@aws-sdk/client-cloudwatch';
import {
  CreateTelemetryPipelineCommand,
  GetTelemetryEnrichmentStatusCommand,
  CreateTelemetryRuleCommand,
  GetTelemetryPipelineCommand,
  GetTelemetryRuleCommand,
  ObservabilityAdminClient,
  TestTelemetryPipelineCommand,
  UpdateTelemetryPipelineCommand,
  UpdateTelemetryRuleCommand,
  ValidateTelemetryPipelineConfigurationCommand,
} from '@aws-sdk/client-observabilityadmin';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTelemetryPipelinesService } from './telemetry-pipelines-service.js';
import {
  createTelemetryRulesService,
  type TelemetryRuleSettings,
} from './telemetry-rules-service.js';
import { createTelemetrySetupService } from './telemetry-setup-service.js';

const observabilityAdminMock = mockClient(ObservabilityAdminClient);
const cloudwatchMock = mockClient(CloudWatchClient);
const getObservabilityAdmin = () => new ObservabilityAdminClient({ region: 'us-east-1' });
const getCloudWatch = () => new CloudWatchClient({ region: 'us-east-1' });

const noDeliverySettings = {
  allowFieldUpdates: false,
  logTypes: [],
  loadBalancerLogging: null,
  wafLogging: null,
  cloudTrailEventSelectors: null,
  mskEnhancedMonitoring: null,
};

const vpcSettings: TelemetryRuleSettings = {
  resourceType: 'AWS::EC2::VPC',
  telemetryType: 'Logs',
  sourceTypes: ['VPC_FLOW_LOGS'],
  destination: {
    logGroupPattern: '/aws/vpc/<resourceId>',
    retentionInDays: 30,
    kmsKeyArn: '',
    vpcFlowLogs: {
      trafficType: 'REJECT',
      maxAggregationInterval: 60,
      logFormat: '${version} ${instance-tag}',
      tagFields: [{ resourceType: 'instance', tagKeys: ['Name'] }],
    },
  },
  selectionCriteria: '',
  ...noDeliverySettings,
  allowFieldUpdates: true,
};

const wafSettings: TelemetryRuleSettings = {
  resourceType: 'AWS::WAFv2::WebACL',
  telemetryType: 'Logs',
  sourceTypes: [],
  destination: { logGroupPattern: '', retentionInDays: null, kmsKeyArn: '', vpcFlowLogs: null },
  selectionCriteria: '',
  ...noDeliverySettings,
  wafLogging: {
    redactedFields: {
      uriPath: true,
      queryString: false,
      method: false,
      headers: ['authorization'],
    },
    loggingFilter: {
      defaultBehavior: 'DROP',
      filters: [
        { behavior: 'KEEP', requirement: 'MEETS_ANY', actions: ['BLOCK'], labels: ['bot:x'] },
      ],
    },
  },
};

beforeEach(() => {
  observabilityAdminMock.reset();
  cloudwatchMock.reset();
});

describe('telemetry rules service', () => {
  it('should keep the settings the form does not show and clear the ones it cleared', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      RuleName: 'vpc-logs',
      TelemetryRule: {
        ResourceType: 'AWS::EC2::VPC',
        TelemetryType: 'Logs',
        Scope: 'OrganizationUnit',
        Regions: ['us-west-2'],
        DestinationConfiguration: {
          DestinationType: 'cloud-watch-logs',
          KmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
          VPCFlowLogParameters: { LogFormat: '${version}', TrafficType: 'ALL' },
        },
      },
    });
    observabilityAdminMock.on(UpdateTelemetryRuleCommand).resolves({});
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    await service.updateRule('vpc-logs', vpcSettings);

    // Assert
    const [update] = observabilityAdminMock.commandCalls(UpdateTelemetryRuleCommand);
    expect(update?.args[0].input).toEqual({
      RuleIdentifier: 'vpc-logs',
      Rule: {
        ResourceType: 'AWS::EC2::VPC',
        TelemetryType: 'Logs',
        TelemetrySourceTypes: ['VPC_FLOW_LOGS'],
        Scope: 'OrganizationUnit',
        Regions: ['us-west-2'],
        AllowFieldUpdates: true,
        DestinationConfiguration: {
          DestinationType: 'cloud-watch-logs',
          DestinationPattern: '/aws/vpc/<resourceId>',
          RetentionInDays: 30,
          VPCFlowLogParameters: {
            LogFormat: '${version} ${instance-tag}',
            TrafficType: 'REJECT',
            MaxAggregationInterval: 60,
            TagFieldSpecifications: [{ ResourceType: 'instance', TagKeys: ['Name'] }],
          },
        },
        SelectionCriteria: undefined,
      },
    });
  });

  it('should change only what the user changed on top of the rule as it is now', async () => {
    // Arrange: the key, the criteria and a condition that Playground can't show came meanwhile
    const kmsKeyArn = 'arn:aws:kms:us-east-1:000000000000:key/1';
    const wafParameters = {
      LogType: 'WAF_LOGS' as const,
      RedactedFields: [{ UriPath: '' }, { SingleHeader: { Name: 'authorization' } }],
      LoggingFilter: {
        DefaultBehavior: 'DROP' as const,
        Filters: [
          { Behavior: 'KEEP' as const, Requirement: 'MEETS_ANY' as const, Conditions: [{}] },
        ],
      },
    };
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      RuleName: 'waf-logs',
      TelemetryRule: {
        ResourceType: 'AWS::WAFv2::WebACL',
        TelemetryType: 'Logs',
        SelectionCriteria: "ResourceTags.env = 'prod'",
        DestinationConfiguration: {
          DestinationType: 'cloud-watch-logs',
          KmsKeyArn: kmsKeyArn,
          WAFLoggingParameters: wafParameters,
        },
      },
    });
    observabilityAdminMock.on(UpdateTelemetryRuleCommand).resolves({});
    const service = createTelemetryRulesService(getObservabilityAdmin);
    const { destination } = wafSettings;

    // Act
    await service.updateRule(
      'waf-logs',
      { ...wafSettings, destination: destination && { ...destination, retentionInDays: 7 } },
      wafSettings,
    );

    // Assert
    const [update] = observabilityAdminMock.commandCalls(UpdateTelemetryRuleCommand);
    expect(update?.args[0].input.Rule).toEqual({
      ResourceType: 'AWS::WAFv2::WebACL',
      TelemetryType: 'Logs',
      SelectionCriteria: "ResourceTags.env = 'prod'",
      DestinationConfiguration: {
        DestinationType: 'cloud-watch-logs',
        KmsKeyArn: kmsKeyArn,
        RetentionInDays: 7,
        WAFLoggingParameters: wafParameters,
      },
    });
  });

  it('should refuse other flow log fields when they were changed elsewhere', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      TelemetryRule: {
        ResourceType: 'AWS::EC2::VPC',
        TelemetryType: 'Logs',
        TelemetrySourceTypes: ['VPC_FLOW_LOGS'],
        DestinationConfiguration: {
          DestinationType: 'cloud-watch-logs',
          VPCFlowLogParameters: { LogFormat: '${version} ${srcaddr}', TrafficType: 'ALL' },
        },
      },
    });
    const service = createTelemetryRulesService(getObservabilityAdmin);
    const { destination } = vpcSettings;
    const vpcFlowLogs = destination?.vpcFlowLogs ?? null;

    // Act
    const save = service.updateRule(
      'vpc-logs',
      {
        ...vpcSettings,
        destination: destination && {
          ...destination,
          vpcFlowLogs: vpcFlowLogs && { ...vpcFlowLogs, trafficType: 'ACCEPT' },
        },
      },
      vpcSettings,
    );

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(observabilityAdminMock.commandCalls(UpdateTelemetryRuleCommand)).toHaveLength(0);
  });

  it('should refuse other selection criteria when they were changed elsewhere', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      TelemetryRule: {
        ResourceType: 'AWS::WAFv2::WebACL',
        TelemetryType: 'Logs',
        SelectionCriteria: "ResourceTags.env = 'prod'",
      },
    });
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    const save = service.updateRule(
      'waf-logs',
      { ...wafSettings, selectionCriteria: "ResourceTags.env = 'test'" },
      wafSettings,
    );

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(observabilityAdminMock.commandCalls(UpdateTelemetryRuleCommand)).toHaveLength(0);
  });

  it('should refuse another type when a setting of the old one was changed elsewhere', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      TelemetryRule: {
        ResourceType: 'AWS::WAFv2::WebACL',
        TelemetryType: 'Logs',
        SelectionCriteria: "ResourceTags.env = 'prod'",
      },
    });
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    const save = service.updateRule('waf-logs', vpcSettings, wafSettings);

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(observabilityAdminMock.commandCalls(UpdateTelemetryRuleCommand)).toHaveLength(0);
  });

  it('should refuse a save when the resource type was changed elsewhere', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      TelemetryRule: { ResourceType: 'AWS::Lambda::Function', TelemetryType: 'Logs' },
    });
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    const save = service.updateRule(
      'vpc-logs',
      { ...vpcSettings, selectionCriteria: "ResourceTags.env = 'prod'" },
      vpcSettings,
    );

    // Assert
    await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(observabilityAdminMock.commandCalls(UpdateTelemetryRuleCommand)).toHaveLength(0);
  });

  it('should send WAF redacted fields and filters as conditions and read them back', async () => {
    // Arrange
    observabilityAdminMock.on(CreateTelemetryRuleCommand).resolves({});
    observabilityAdminMock.on(GetTelemetryRuleCommand).callsFake(() => {
      const [create] = observabilityAdminMock.commandCalls(CreateTelemetryRuleCommand);
      return { RuleName: 'waf', TelemetryRule: create?.args[0].input.Rule };
    });
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    const rule = await service.createRule('waf', wafSettings);

    // Assert
    const [create] = observabilityAdminMock.commandCalls(CreateTelemetryRuleCommand);
    expect(create?.args[0].input.Rule?.DestinationConfiguration?.WAFLoggingParameters).toEqual({
      LogType: 'WAF_LOGS',
      RedactedFields: [{ UriPath: '' }, { SingleHeader: { Name: 'authorization' } }],
      LoggingFilter: {
        DefaultBehavior: 'DROP',
        Filters: [
          {
            Behavior: 'KEEP',
            Requirement: 'MEETS_ANY',
            Conditions: [
              { ActionCondition: { Action: 'BLOCK' } },
              { LabelNameCondition: { LabelName: 'bot:x' } },
            ],
          },
        ],
      },
    });
    expect(rule.settings).toEqual(wafSettings);
  });

  it('should send MSK monitoring without a log destination', async () => {
    // Arrange
    observabilityAdminMock.on(CreateTelemetryRuleCommand).resolves({});
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({ RuleName: 'msk' });
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    await service.createRule('msk', {
      ...vpcSettings,
      resourceType: 'AWS::MSK::Cluster',
      telemetryType: 'Metrics',
      sourceTypes: [],
      destination: null,
      allowFieldUpdates: false,
      mskEnhancedMonitoring: 'PER_BROKER',
    });

    // Assert
    const [create] = observabilityAdminMock.commandCalls(CreateTelemetryRuleCommand);
    expect(create?.args[0].input.Rule?.DestinationConfiguration).toEqual({
      MskMonitoringParameters: { EnhancedMonitoring: 'PER_BROKER' },
    });
  });

  it('should read a rule into the form settings', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      RuleName: 'traces',
      RuleArn: 'arn:aws:observabilityadmin:us-east-1:000000000000:telemetry-rule/traces',
      CreatedTimeStamp: 0,
      TelemetryRule: { ResourceType: 'AWS::Lambda::Function', TelemetryType: 'Traces' },
    });
    const service = createTelemetryRulesService(getObservabilityAdmin);

    // Act
    const rule = await service.getRule('traces');

    // Assert
    expect(rule).toMatchObject({
      name: 'traces',
      resourceType: 'AWS::Lambda::Function',
      created: '1970-01-01T00:00:00.000Z',
      lastUpdated: null,
      settings: {
        resourceType: 'AWS::Lambda::Function',
        telemetryType: 'Traces',
        sourceTypes: [],
        destination: null,
        selectionCriteria: '',
        ...noDeliverySettings,
      },
    });
  });
});

describe('telemetry pipelines service', () => {
  it('should refuse a configuration with defects and create nothing', async () => {
    // Arrange
    observabilityAdminMock.on(ValidateTelemetryPipelineConfigurationCommand).resolves({
      Errors: [
        {
          Message: "required property 'pipeline' not found",
          Reason: 'MISSING_FIELD',
          FieldMap: { name: 'pipeline' },
        },
      ],
    });
    const service = createTelemetryPipelinesService(getObservabilityAdmin);

    // Act
    const creating = service.createPipeline('logs', 'a: 1');

    // Assert
    await expect(creating).rejects.toMatchObject({
      name: 'ValidationException',
      message: "The pipeline configuration is not valid. required property 'pipeline' not found",
    });
    expect(observabilityAdminMock.commandCalls(CreateTelemetryPipelineCommand)).toHaveLength(0);
  });

  it('should refuse an edit when the configuration was changed elsewhere', async () => {
    // Arrange
    observabilityAdminMock
      .on(ValidateTelemetryPipelineConfigurationCommand)
      .resolves({ Errors: [] })
      .on(GetTelemetryPipelineCommand)
      .resolves({ Pipeline: { Name: 'orders', Configuration: { Body: 'elsewhere' } } })
      .on(UpdateTelemetryPipelineCommand)
      .resolves({});
    const service = createTelemetryPipelinesService(getObservabilityAdmin);

    // Act
    const refused = service.updatePipeline('orders', 'mine', 'opened');

    // Assert
    await expect(refused).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
    expect(observabilityAdminMock.commandCalls(UpdateTelemetryPipelineCommand)).toHaveLength(0);
    await service.updatePipeline('orders', 'mine', 'elsewhere');
    expect(observabilityAdminMock.commandCalls(UpdateTelemetryPipelineCommand)).toHaveLength(1);
  });

  it('should name the field of each configuration error', async () => {
    // Arrange
    observabilityAdminMock.on(ValidateTelemetryPipelineConfigurationCommand).resolves({
      Errors: [{ Message: 'unknown', FieldMap: { path: 'root' } }, { Message: 'parse' }],
    });
    const service = createTelemetryPipelinesService(getObservabilityAdmin);

    // Act
    const errors = await service.validateConfiguration('a: 1');

    // Assert
    expect(errors).toEqual([
      { message: 'unknown', field: 'root' },
      { message: 'parse', field: null },
    ]);
  });
});

describe('telemetry pipeline tests', () => {
  it('should run sample records and report each output or error', async () => {
    // Arrange
    observabilityAdminMock.on(ValidateTelemetryPipelineConfigurationCommand).resolves({});
    observabilityAdminMock.on(TestTelemetryPipelineCommand).resolves({
      Results: [
        { Record: { Data: '{"a":1}', Type: 'JSON' } },
        { Error: { Message: 'the parse_json processor cannot read the record' } },
      ],
    });
    const service = createTelemetryPipelinesService(getObservabilityAdmin);

    // Act
    const results = await service.testPipeline({
      configuration: 'pipeline: {}',
      recordFormat: 'STRING',
      signalType: 'LOG',
      records: ['{"a":1}', 'x'],
    });

    // Assert
    const [test] = observabilityAdminMock.commandCalls(TestTelemetryPipelineCommand);
    expect(test?.args[0].input).toEqual({
      Configuration: { Body: 'pipeline: {}' },
      SignalType: 'LOG',
      Records: [
        { Data: '{"a":1}', Type: 'STRING' },
        { Data: 'x', Type: 'STRING' },
      ],
    });
    expect(results).toEqual([
      { record: { data: '{"a":1}', format: 'JSON' }, error: null },
      { record: null, error: 'the parse_json processor cannot read the record' },
    ]);
  });

  it('should refuse to test a configuration with defects', async () => {
    // Arrange
    observabilityAdminMock.on(ValidateTelemetryPipelineConfigurationCommand).resolves({
      Errors: [{ Message: "required property 'pipeline' not found" }],
    });
    const service = createTelemetryPipelinesService(getObservabilityAdmin);

    // Act
    const testing = service.testPipeline({
      configuration: 'a: 1',
      recordFormat: 'STRING',
      signalType: 'LOG',
      records: ['x'],
    });

    // Assert
    await expect(testing).rejects.toMatchObject({ name: 'ValidationException' });
    expect(observabilityAdminMock.commandCalls(TestTelemetryPipelineCommand)).toHaveLength(0);
  });
});

describe('telemetry setup service', () => {
  it('should report resource tags for telemetry as stopped before it was ever turned on', async () => {
    // Arrange
    const neverStarted = Object.assign(new Error('never been started'), {
      name: 'ResourceNotFoundException',
      $metadata: { httpStatusCode: 404 },
    });
    observabilityAdminMock.on(GetTelemetryEnrichmentStatusCommand).rejects(neverStarted);
    const service = createTelemetrySetupService(getObservabilityAdmin, getCloudWatch);

    // Act
    const enrichment = await service.getTelemetryEnrichment();

    // Assert
    expect(enrichment).toEqual({ status: 'Stopped', resourceExplorerViewArn: null });
  });

  describe('startOTelEnrichment', () => {
    const running = {
      Status: 'Running' as const,
      EnableTagEnrichment: true,
      IncludeFilters: [{ Namespace: 'AWS/EC2' }],
    };
    const opened = {
      status: 'Running',
      enableTagEnrichment: true,
      includeFilters: [{ namespace: 'AWS/EC2', metricNames: [] }],
      excludeFilters: [],
    };
    const edited = { enableTagEnrichment: false, includeFilters: [], excludeFilters: [] };

    it('should start again with the old settings when the new ones are refused', async () => {
      // Arrange
      cloudwatchMock.on(GetOTelEnrichmentCommand).resolves(running);
      cloudwatchMock.on(StopOTelEnrichmentCommand).resolves({});
      cloudwatchMock
        .on(StartOTelEnrichmentCommand)
        .rejectsOnce(new Error('Not a namespace.'))
        .resolves({});
      const service = createTelemetrySetupService(getObservabilityAdmin, getCloudWatch);

      // Act
      const save = service.startOTelEnrichment(edited, opened);

      // Assert
      await expect(save).rejects.toThrow('Not a namespace.');
      const starts = cloudwatchMock.commandCalls(StartOTelEnrichmentCommand);
      expect(starts.map((call) => call.args[0].input)).toEqual([
        { EnableTagEnrichment: false },
        { EnableTagEnrichment: true, IncludeFilters: [{ Namespace: 'AWS/EC2' }] },
      ]);
    });

    it('should not start again when it was turned off elsewhere', async () => {
      // Arrange
      cloudwatchMock.on(GetOTelEnrichmentCommand).resolves({ Status: 'Stopped' });
      const service = createTelemetrySetupService(getObservabilityAdmin, getCloudWatch);

      // Act
      const save = service.startOTelEnrichment(edited, opened);

      // Assert
      await expect(save).rejects.toMatchObject({ name: 'ChangedSinceOpened' });
      expect(cloudwatchMock.commandCalls(StartOTelEnrichmentCommand)).toHaveLength(0);
    });
  });
});
