import { CloudWatchClient } from '@aws-sdk/client-cloudwatch';
import {
  CreateTelemetryPipelineCommand,
  GetTelemetryEnrichmentStatusCommand,
  GetTelemetryRuleCommand,
  ObservabilityAdminClient,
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
const getObservabilityAdmin = () => new ObservabilityAdminClient({ region: 'us-east-1' });
const getCloudWatch = () => new CloudWatchClient({ region: 'us-east-1' });

const vpcSettings: TelemetryRuleSettings = {
  resourceType: 'AWS::EC2::VPC',
  telemetryType: 'Logs',
  sourceTypes: ['VPC_FLOW_LOGS'],
  destination: {
    logGroupPattern: '/aws/vpc/<resourceId>',
    retentionInDays: 30,
    vpcFlowLogs: { trafficType: 'REJECT', maxAggregationInterval: 60 },
  },
  selectionCriteria: '',
};

beforeEach(() => {
  observabilityAdminMock.reset();
});

describe('telemetry rules service', () => {
  it('should keep the settings the form does not edit when it updates a rule', async () => {
    // Arrange
    observabilityAdminMock.on(GetTelemetryRuleCommand).resolves({
      RuleName: 'vpc-logs',
      TelemetryRule: {
        ResourceType: 'AWS::EC2::VPC',
        TelemetryType: 'Logs',
        Scope: 'OrganizationUnit',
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
        DestinationConfiguration: {
          DestinationType: 'cloud-watch-logs',
          DestinationPattern: '/aws/vpc/<resourceId>',
          RetentionInDays: 30,
          KmsKeyArn: 'arn:aws:kms:us-east-1:000000000000:key/1',
          VPCFlowLogParameters: {
            LogFormat: '${version}',
            TrafficType: 'REJECT',
            MaxAggregationInterval: 60,
          },
        },
        SelectionCriteria: undefined,
      },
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
});
