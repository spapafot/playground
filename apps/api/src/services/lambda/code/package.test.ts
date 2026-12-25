import {
  GetFunctionCommand,
  GetFunctionConfigurationCommand,
  GetFunctionUrlConfigCommand,
  GetRuntimeManagementConfigCommand,
  LambdaClient,
  PutRuntimeManagementConfigCommand,
  UpdateFunctionCodeCommand,
  UpdateFunctionConfigurationCommand,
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
import { MAX_DOWNLOAD_BYTES } from './code-service.js';
import { createCodeRoutes } from './routes.js';

const ZIP_BYTES = new Uint8Array([80, 75, 3, 4]);
const CODE_LOCATION = 'https://127.0.0.1:9297/package';
const RUNTIME_VERSION_ARN = 'arn:aws:lambda:us-east-1::runtime:0123';
const BASE_PATH = `/functions/${TEST_FUNCTION_NAME}`;
const lambdaMock = mockClient(LambdaClient);
const downloadArchive = vi.fn<(location: string, maxBytes?: number) => Promise<Uint8Array>>();
const routes = withApiErrors(createCodeRoutes(createTestLambdaContext({ downloadArchive })));

beforeEach(() => {
  lambdaMock.reset();
  downloadArchive.mockReset().mockResolvedValue(ZIP_BYTES);
  lambdaMock.on(GetFunctionConfigurationCommand).resolves(activeConfiguration());
  lambdaMock
    .on(GetFunctionCommand)
    .resolves({ Configuration: activeConfiguration(), Code: { Location: CODE_LOCATION } });
  lambdaMock.on(GetFunctionUrlConfigCommand).rejects(lambdaNotFound());
  lambdaMock.on(UpdateFunctionCodeCommand).resolves({});
});

describe('/functions/:name/package', () => {
  it('should download the whole package, also above the limit of the editor', async () => {
    const response = await routes.request(`${BASE_PATH}/package?qualifier=3`);

    expect(downloadArchive).toHaveBeenCalledWith(CODE_LOCATION, MAX_DOWNLOAD_BYTES);
    expect(response.headers.get('Content-Type')).toBe('application/zip');
    expect(response.headers.get('Content-Disposition')).toContain(`${TEST_FUNCTION_NAME}-3.zip`);
  });

  it('should replace the package with an object of Amazon S3', async () => {
    const response = await callRoute(routes, `${BASE_PATH}/package`, 'PUT', {
      s3Bucket: 'code',
      s3Key: 'orders.zip',
    });

    expect(response.status).toBe(200);
    expect(lambdaMock.commandCalls(UpdateFunctionCodeCommand)[0]?.args[0].input).toMatchObject({
      S3Bucket: 'code',
      S3Key: 'orders.zip',
    });
  });

  it('should refuse a request without a package', async () => {
    const response = await callRoute(routes, `${BASE_PATH}/package`, 'PUT', {});

    expect(response.status).toBe(400);
  });
});

describe('/functions/:name/architecture', () => {
  it('should deploy the same package again for the other architecture', async () => {
    const response = await callRoute(routes, `${BASE_PATH}/architecture`, 'PUT', {
      architecture: 'arm64',
    });

    expect(response.status).toBe(200);
    expect(lambdaMock.commandCalls(UpdateFunctionCodeCommand)[0]?.args[0].input).toEqual({
      FunctionName: TEST_FUNCTION_NAME,
      ZipFile: ZIP_BYTES,
      Architectures: ['arm64'],
    });
  });

  it('should put the runtime back when the architecture is refused', async () => {
    // Arrange
    lambdaMock.on(UpdateFunctionConfigurationCommand).resolves({});
    lambdaMock.on(UpdateFunctionCodeCommand).rejects(new Error('Not available for this package'));

    // Act
    const response = await callRoute(routes, `${BASE_PATH}/architecture`, 'PUT', {
      architecture: 'arm64',
      runtime: 'nodejs24.x',
    });

    // Assert
    expect(response.body).toMatchObject({ error: { message: 'Not available for this package' } });
    expect(
      lambdaMock.commandCalls(UpdateFunctionConfigurationCommand).map(({ args }) => args[0].input),
    ).toEqual([
      { FunctionName: TEST_FUNCTION_NAME, Runtime: 'nodejs24.x' },
      { FunctionName: TEST_FUNCTION_NAME, Runtime: 'nodejs22.x' },
    ]);
  });
});

describe('/functions/:name/runtime-management', () => {
  it('should pin a runtime version', async () => {
    // Arrange
    lambdaMock.on(PutRuntimeManagementConfigCommand).resolves({});
    lambdaMock
      .on(GetRuntimeManagementConfigCommand)
      .resolves({ UpdateRuntimeOn: 'Manual', RuntimeVersionArn: RUNTIME_VERSION_ARN });

    // Act
    const response = await callRoute(routes, `${BASE_PATH}/runtime-management`, 'PUT', {
      updateRuntimeOn: 'Manual',
      runtimeVersionArn: RUNTIME_VERSION_ARN,
    });

    // Assert
    expect(response.body).toEqual({
      runtimeManagement: { updateRuntimeOn: 'Manual', runtimeVersionArn: RUNTIME_VERSION_ARN },
    });
  });

  it('should ask for the version ARN with Manual', async () => {
    const response = await callRoute(routes, `${BASE_PATH}/runtime-management`, 'PUT', {
      updateRuntimeOn: 'Manual',
    });

    expect(response.status).toBe(400);
  });
});
