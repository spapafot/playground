import {
  APIGatewayClient,
  CreateDeploymentCommand,
  CreateStageCommand,
  GetDeploymentsCommand,
  GetStageCommand,
  GetStagesCommand,
  type Stage,
  UpdateStageCommand,
} from '@aws-sdk/client-api-gateway';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestApigatewayContext } from '../apigateway-test-context.js';
import type { StageSettingsInput } from './rest-stage-mappers.js';
import { createRestStagesService } from './rest-stages-service.js';
import { createRestStageRoutes } from './routes.js';

const API_ID = 'r1s2t3u4v5';
const LOG_GROUP_ARN = 'arn:aws:logs:us-east-1:000000000000:log-group:access-logs';
const apiGatewayMock = mockClient(APIGatewayClient);
const service = createRestStagesService(createTestApigatewayContext());

const PLAIN_STAGE: Stage = {
  stageName: 'prod',
  deploymentId: 'dep1',
  methodSettings: {},
  tracingEnabled: false,
};

const UNCHANGED_SETTINGS: StageSettingsInput = {
  description: '',
  tracingEnabled: false,
  clientCertificateId: null,
  logging: { level: 'OFF', dataTrace: false, detailedMetrics: false },
  throttling: { enabled: true, rateLimit: 100, burstLimit: 50 },
  accessLog: null,
};

function patchesSent() {
  return apiGatewayMock.commandCalls(UpdateStageCommand)[0]?.args[0].input.patchOperations;
}

beforeEach(() => apiGatewayMock.reset());

describe('REST stage details', () => {
  it('should read the stage-wide settings from the */* method settings', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      variables: { color: 'blue' },
      tracingEnabled: true,
      methodSettings: {
        '*/*': {
          loggingLevel: 'INFO',
          dataTraceEnabled: true,
          metricsEnabled: true,
          throttlingRateLimit: -1,
          throttlingBurstLimit: -1,
        },
      },
      accessLogSettings: { destinationArn: LOG_GROUP_ARN, format: '$context.requestId' },
      canarySettings: { percentTraffic: 20, deploymentId: 'dep2' },
    });

    // Act
    const stage = await service.getStage(API_ID, 'prod');

    // Assert
    expect(stage).toMatchObject({
      name: 'prod',
      variables: { color: 'blue' },
      tracingEnabled: true,
      logging: { level: 'INFO', dataTrace: true, detailedMetrics: true },
      throttling: { enabled: false, rateLimit: null, burstLimit: null },
      accessLog: { destinationArn: LOG_GROUP_ARN, format: '$context.requestId' },
      canary: {
        percentTraffic: 20,
        deploymentId: 'dep2',
        stageVariableOverrides: {},
        useStageCache: false,
      },
    });
  });

  it('should treat a stage without method settings as logging off with no limits of its own', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves(PLAIN_STAGE);

    // Act
    const stage = await service.getStage(API_ID, 'prod');

    // Assert
    expect(stage.logging).toEqual({ level: 'OFF', dataTrace: false, detailedMetrics: false });
    expect(stage.throttling).toEqual({ enabled: true, rateLimit: null, burstLimit: null });
    expect(stage.accessLog).toBeNull();
    expect(stage.canary).toBeNull();
  });

  it('should create a stage on a deployment with its variables', async () => {
    // Arrange
    apiGatewayMock.on(CreateStageCommand).resolves({ ...PLAIN_STAGE, stageName: 'beta' });

    // Act
    await service.createStage(API_ID, {
      stageName: 'beta',
      deploymentId: 'dep1',
      description: '',
      variables: { color: 'red' },
    });

    // Assert
    expect(apiGatewayMock.commandCalls(CreateStageCommand)[0]?.args[0].input).toEqual({
      restApiId: API_ID,
      stageName: 'beta',
      deploymentId: 'dep1',
      description: undefined,
      variables: { color: 'red' },
    });
  });
});

describe('REST stage settings', () => {
  it('should send only the settings that changed', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      methodSettings: { '*/*': { throttlingRateLimit: 100, throttlingBurstLimit: 50 } },
    });
    apiGatewayMock.on(UpdateStageCommand).resolves(PLAIN_STAGE);

    // Act
    await service.updateSettings(API_ID, 'prod', {
      ...UNCHANGED_SETTINGS,
      description: 'Production',
      tracingEnabled: true,
      logging: { level: 'OFF', dataTrace: false, detailedMetrics: true },
      accessLog: { destinationArn: LOG_GROUP_ARN, format: '$context.requestId' },
    });

    // Assert
    expect(patchesSent()).toEqual([
      { op: 'replace', path: '/description', value: 'Production' },
      { op: 'replace', path: '/tracingEnabled', value: 'true' },
      { op: 'replace', path: '/*/*/metrics/enabled', value: 'true' },
      { op: 'replace', path: '/accessLogSettings/destinationArn', value: LOG_GROUP_ARN },
      { op: 'replace', path: '/accessLogSettings/format', value: '$context.requestId' },
    ]);
  });

  it('should store -1 limits when throttling is turned off and remove access logging', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      methodSettings: { '*/*': { throttlingRateLimit: 100, throttlingBurstLimit: 50 } },
      accessLogSettings: { destinationArn: LOG_GROUP_ARN, format: '$context.requestId' },
    });
    apiGatewayMock.on(UpdateStageCommand).resolves(PLAIN_STAGE);

    // Act
    await service.updateSettings(API_ID, 'prod', {
      ...UNCHANGED_SETTINGS,
      throttling: { enabled: false, rateLimit: 100, burstLimit: 50 },
    });

    // Assert
    expect(patchesSent()).toEqual([
      { op: 'replace', path: '/*/*/throttling/rateLimit', value: '-1' },
      { op: 'replace', path: '/*/*/throttling/burstLimit', value: '-1' },
      { op: 'remove', path: '/accessLogSettings' },
    ]);
  });

  it('should not call UpdateStage when nothing changed', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      methodSettings: { '*/*': { throttlingRateLimit: 100, throttlingBurstLimit: 50 } },
    });

    // Act
    await service.updateSettings(API_ID, 'prod', UNCHANGED_SETTINGS);

    // Assert
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)).toHaveLength(0);
  });

  it('should remove, change and add stage variables', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      variables: { color: 'blue', size: 'large', old: 'x' },
    });
    apiGatewayMock.on(UpdateStageCommand).resolves(PLAIN_STAGE);

    // Act
    await service.updateVariables(API_ID, 'prod', { color: 'blue', size: 'small', shape: 'round' });

    // Assert
    expect(patchesSent()).toEqual([
      { op: 'remove', path: '/variables/old' },
      { op: 'replace', path: '/variables/size', value: 'small' },
      { op: 'replace', path: '/variables/shape', value: 'round' },
    ]);
  });

  it('should point the stage at another deployment', async () => {
    // Arrange
    apiGatewayMock.on(UpdateStageCommand).resolves(PLAIN_STAGE);

    // Act
    await service.changeDeployment(API_ID, 'prod', 'dep0');

    // Assert
    expect(patchesSent()).toEqual([{ op: 'replace', path: '/deploymentId', value: 'dep0' }]);
  });
});

describe('REST stage canary', () => {
  it('should create the canary with its traffic share and overrides', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves(PLAIN_STAGE);
    apiGatewayMock.on(UpdateStageCommand).resolves(PLAIN_STAGE);

    // Act
    await service.saveCanary(API_ID, 'prod', {
      percentTraffic: 10,
      stageVariableOverrides: { color: 'red' },
      useStageCache: false,
    });

    // Assert
    expect(patchesSent()).toEqual([
      { op: 'replace', path: '/canarySettings/percentTraffic', value: '10' },
      { op: 'replace', path: '/canarySettings/useStageCache', value: 'false' },
      { op: 'replace', path: '/canarySettings/stageVariableOverrides/color', value: 'red' },
    ]);
  });

  it('should promote the canary: its deployment and overrides move to the stage', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      variables: { color: 'blue', size: 'large' },
      canarySettings: {
        percentTraffic: 10,
        deploymentId: 'dep2',
        stageVariableOverrides: { color: 'red' },
      },
    });
    apiGatewayMock.on(UpdateStageCommand).resolves(PLAIN_STAGE);

    // Act
    await service.promoteCanary(API_ID, 'prod');

    // Assert
    expect(patchesSent()).toEqual([
      { op: 'replace', path: '/variables/color', value: 'red' },
      { op: 'replace', path: '/deploymentId', value: 'dep2' },
      { op: 'remove', path: '/canarySettings' },
    ]);
  });

  it('should deploy into the canary with its current settings', async () => {
    // Arrange
    apiGatewayMock.on(GetStageCommand).resolves({
      ...PLAIN_STAGE,
      canarySettings: { percentTraffic: 30, deploymentId: 'dep1', useStageCache: false },
    });
    apiGatewayMock.on(CreateDeploymentCommand).resolves({ id: 'dep3' });

    // Act
    const result = await service.deployToCanary(API_ID, 'prod', 'Try the new mapping');

    // Assert
    expect(result).toEqual({ deploymentId: 'dep3' });
    expect(apiGatewayMock.commandCalls(CreateDeploymentCommand)[0]?.args[0].input).toEqual({
      restApiId: API_ID,
      stageName: 'prod',
      description: 'Try the new mapping',
      canarySettings: { percentTraffic: 30, stageVariableOverrides: {}, useStageCache: false },
    });
  });
});

describe('REST deployment history', () => {
  it('should list deployments newest first with the stages that serve them', async () => {
    // Arrange
    apiGatewayMock.on(GetDeploymentsCommand).resolves({
      items: [
        { id: 'dep1', description: 'first', createdDate: new Date('2026-01-01T00:00:00Z') },
        { id: 'dep2', createdDate: new Date('2026-01-02T00:00:00Z') },
      ],
    });
    apiGatewayMock.on(GetStagesCommand).resolves({
      item: [
        { stageName: 'prod', deploymentId: 'dep1', canarySettings: { deploymentId: 'dep2' } },
        { stageName: 'beta', deploymentId: 'dep2' },
      ],
    });

    // Act
    const deployments = await service.listDeployments(API_ID);

    // Assert
    expect(deployments).toEqual([
      {
        id: 'dep2',
        description: null,
        createdDate: '2026-01-02T00:00:00.000Z',
        stages: ['beta', 'prod (canary)'],
      },
      {
        id: 'dep1',
        description: 'first',
        createdDate: '2026-01-01T00:00:00.000Z',
        stages: ['prod'],
      },
    ]);
  });
});

describe('REST stage routes', () => {
  const routes = createRestStageRoutes(service);

  async function put(path: string, body: unknown) {
    return routes.request(path, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  }

  it('should refuse a variable value with characters API Gateway does not allow', async () => {
    // Act
    const response = await put('/prod/variables', { variables: { color: 'blue!' } });

    // Assert
    expect(response.status).toBe(400);
    expect(apiGatewayMock.commandCalls(UpdateStageCommand)).toHaveLength(0);
  });

  it('should refuse an access log format without a request ID', async () => {
    // Act
    const response = await put('/prod/settings', {
      ...UNCHANGED_SETTINGS,
      accessLog: { destinationArn: LOG_GROUP_ARN, format: '$context.status' },
    });

    // Assert
    expect(response.status).toBe(400);
    expect(apiGatewayMock.commandCalls(GetStageCommand)).toHaveLength(0);
  });

  it('should refuse a canary share above 100 percent', async () => {
    // Act
    const response = await put('/prod/canary', {
      percentTraffic: 101,
      stageVariableOverrides: {},
      useStageCache: false,
    });

    // Assert
    expect(response.status).toBe(400);
  });
});
