import {
  DeleteLayerVersionCommand,
  GetFunctionConfigurationCommand,
  GetLayerVersionByArnCommand,
  GetLayerVersionCommand,
  LambdaClient,
  ListFunctionsCommand,
  ListLayersCommand,
  ListLayerVersionsCommand,
  PublishLayerVersionCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activeConfiguration,
  callRoute,
  createTestLambdaContext,
  lambdaNotFound,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createLayersRoutes } from './routes.js';

const LAYER_ARN = 'arn:aws:lambda:us-east-1:000000000000:layer:shared';
const VERSION_ARN = `${LAYER_ARN}:2`;
const VERSION = {
  LayerVersionArn: VERSION_ARN,
  Version: 2,
  Description: 'Shared code',
  CreatedDate: '2026-11-14T17:12:16.268+0000',
  CompatibleRuntimes: ['nodejs22.x' as const],
  CompatibleArchitectures: ['x86_64' as const],
};
const ZIP_BYTES = new Uint8Array([80, 75, 3, 4]);
const lambdaMock = mockClient(LambdaClient);
const downloadArchive = vi.fn<(location: string, maxBytes?: number) => Promise<Uint8Array>>();
const routes = withApiErrors(createLayersRoutes(createTestLambdaContext({ downloadArchive })));

beforeEach(() => {
  lambdaMock.reset();
  downloadArchive.mockReset();
});

describe('layers', () => {
  it('should list each layer by its latest version', async () => {
    lambdaMock
      .on(ListLayersCommand)
      .resolves({ Layers: [{ LayerName: 'shared', LatestMatchingVersion: VERSION }] });

    const response = await callRoute(routes, '/layers');

    expect(response.body).toEqual({
      layers: [
        {
          layerName: 'shared',
          version: 2,
          layerVersionArn: VERSION_ARN,
          description: 'Shared code',
          createdDate: '2026-11-14T17:12:16.268Z',
          compatibleRuntimes: ['nodejs22.x'],
          compatibleArchitectures: ['x86_64'],
          licenseInfo: '',
        },
      ],
    });
  });

  it('should answer 404 for a layer without versions, which the emulator lists as empty', async () => {
    lambdaMock.on(ListLayerVersionsCommand).resolves({ LayerVersions: [] });

    const response = await callRoute(routes, '/layers/missing/versions');

    expect(response.status).toBe(404);
  });

  it('should publish an uploaded package', async () => {
    // Arrange
    lambdaMock.on(PublishLayerVersionCommand).resolves(VERSION);

    // Act
    const response = await callRoute(routes, '/layers', 'POST', {
      layerName: 'shared',
      compatibleRuntimes: ['nodejs22.x'],
      content: { zipFile: Buffer.from(ZIP_BYTES).toString('base64') },
    });

    // Assert
    expect(response.status).toBe(201);
    const input = lambdaMock.commandCalls(PublishLayerVersionCommand)[0]?.args[0].input;
    expect(input).toMatchObject({ LayerName: 'shared', CompatibleRuntimes: ['nodejs22.x'] });
    expect([...(input?.Content?.ZipFile ?? [])]).toEqual([...ZIP_BYTES]);
  });

  it('should publish a new version from Amazon S3', async () => {
    // Arrange
    lambdaMock.on(PublishLayerVersionCommand).resolves(VERSION);

    // Act
    const response = await callRoute(routes, '/layers/shared/versions', 'POST', {
      content: { s3Bucket: 'code', s3Key: 'layer.zip' },
    });

    // Assert
    expect(response.status).toBe(201);
    expect(lambdaMock.commandCalls(PublishLayerVersionCommand)[0]?.args[0].input).toMatchObject({
      LayerName: 'shared',
      Content: { S3Bucket: 'code', S3Key: 'layer.zip' },
    });
  });

  it('should refuse a layer name with other characters', async () => {
    const response = await callRoute(routes, '/layers', 'POST', {
      layerName: 'my layer',
      content: { zipFile: 'UEs=' },
    });

    expect(response.status).toBe(400);
  });

  it('should name the functions that use a version', async () => {
    // Arrange
    lambdaMock
      .on(GetLayerVersionCommand)
      .resolves({ ...VERSION, Content: { CodeSize: 176, CodeSha256: 'hash' } });
    lambdaMock.on(ListFunctionsCommand).resolves({
      Functions: [
        activeConfiguration({ Layers: [{ Arn: VERSION_ARN }] }),
        activeConfiguration({ FunctionName: 'other', Layers: [{ Arn: `${LAYER_ARN}:1` }] }),
      ],
    });

    // Act
    const response = await callRoute(routes, '/layers/shared/versions/2');

    // Assert
    expect(response.body).toMatchObject({
      layerVersion: { version: 2, codeSize: 176, functionNames: [TEST_FUNCTION_NAME] },
    });
  });

  it('should send a version as a zip download', async () => {
    // Arrange
    lambdaMock
      .on(GetLayerVersionCommand)
      .resolves({ ...VERSION, Content: { Location: 'https://127.0.0.1/layer' } });
    downloadArchive.mockResolvedValue(ZIP_BYTES);

    // Act
    const response = await routes.request('/layers/shared/versions/2/package');

    // Assert
    expect(response.headers.get('Content-Disposition')).toContain('shared-2.zip');
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(ZIP_BYTES);
  });

  it('should delete one version', async () => {
    lambdaMock.on(DeleteLayerVersionCommand).resolves({});

    const response = await callRoute(routes, '/layers/shared/versions/2', 'DELETE');

    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(DeleteLayerVersionCommand)[0]?.args[0].input).toEqual({
      LayerName: 'shared',
      VersionNumber: 2,
    });
  });
});

describe('GET /functions/:name/layers', () => {
  it('should keep the merge order and a layer version that was deleted', async () => {
    // Arrange
    lambdaMock
      .on(GetFunctionConfigurationCommand)
      .resolves(activeConfiguration({ Layers: [{ Arn: `${LAYER_ARN}:1` }, { Arn: VERSION_ARN }] }));
    lambdaMock.on(GetLayerVersionByArnCommand, { Arn: `${LAYER_ARN}:1` }).rejects(lambdaNotFound());
    lambdaMock.on(GetLayerVersionByArnCommand, { Arn: VERSION_ARN }).resolves(VERSION);

    // Act
    const response = await callRoute(routes, `/functions/${TEST_FUNCTION_NAME}/layers`);

    // Assert
    expect(response.body).toEqual({
      layers: [
        {
          mergeOrder: 1,
          layerVersionArn: `${LAYER_ARN}:1`,
          layerName: 'shared',
          version: 1,
          compatibleRuntimes: null,
          compatibleArchitectures: null,
        },
        {
          mergeOrder: 2,
          layerVersionArn: VERSION_ARN,
          layerName: 'shared',
          version: 2,
          compatibleRuntimes: ['nodejs22.x'],
          compatibleArchitectures: ['x86_64'],
        },
      ],
    });
  });
});
