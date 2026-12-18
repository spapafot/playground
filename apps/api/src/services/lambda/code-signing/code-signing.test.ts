import {
  CreateCodeSigningConfigCommand,
  DeleteCodeSigningConfigCommand,
  DeleteFunctionCodeSigningConfigCommand,
  GetCodeSigningConfigCommand,
  GetFunctionCodeSigningConfigCommand,
  LambdaClient,
  ListFunctionsByCodeSigningConfigCommand,
  PutFunctionCodeSigningConfigCommand,
} from '@aws-sdk/client-lambda';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLambdaContext,
  TEST_FUNCTION_ARN,
  TEST_FUNCTION_NAME,
  withApiErrors,
} from '../lambda-test-context.js';
import { createCodeSigningRoutes } from './routes.js';

const lambdaMock = mockClient(LambdaClient);
const CONFIG_ARN =
  'arn:aws:lambda:us-east-1:000000000000:code-signing-config:csc-0f6c334abcdea4d8b';
const PROFILE_ARN = 'arn:aws:signer:us-east-1:000000000000:/signing-profiles/releases/a1B2c3D4e5';
const CONFIG_PATH = `/code-signing-configs/${encodeURIComponent(CONFIG_ARN)}`;
const FUNCTION_PATH = `/functions/${TEST_FUNCTION_NAME}/code-signing-config`;
const LAMBDA_CONFIG = {
  CodeSigningConfigId: 'csc-0f6c334abcdea4d8b',
  CodeSigningConfigArn: CONFIG_ARN,
  Description: 'Releases',
  AllowedPublishers: { SigningProfileVersionArns: [PROFILE_ARN] },
  CodeSigningPolicies: { UntrustedArtifactOnDeployment: 'Enforce' as const },
  LastModified: '2026-11-14T17:12:16.268+0000',
};
const CONFIG = {
  id: 'csc-0f6c334abcdea4d8b',
  arn: CONFIG_ARN,
  description: 'Releases',
  signingProfileVersionArns: [PROFILE_ARN],
  untrustedArtifactPolicy: 'Enforce',
  lastModified: '2026-11-14T17:12:16.268Z',
};
const routes = withApiErrors(createCodeSigningRoutes(createTestLambdaContext()));

beforeEach(() => {
  lambdaMock.reset();
  lambdaMock.on(GetCodeSigningConfigCommand).resolves({ CodeSigningConfig: LAMBDA_CONFIG });
  lambdaMock.on(CreateCodeSigningConfigCommand).resolves({ CodeSigningConfig: LAMBDA_CONFIG });
  lambdaMock.on(DeleteCodeSigningConfigCommand).resolves({});
  lambdaMock.on(DeleteFunctionCodeSigningConfigCommand).resolves({});
  lambdaMock.on(PutFunctionCodeSigningConfigCommand).resolves({});
});

describe('code signing configurations', () => {
  it('should show a configuration with the functions that use it', async () => {
    lambdaMock
      .on(ListFunctionsByCodeSigningConfigCommand)
      .resolves({ FunctionArns: [TEST_FUNCTION_ARN] });

    const response = await callRoute(routes, CONFIG_PATH);

    expect(response.body).toEqual({
      codeSigningConfig: { ...CONFIG, functionArns: [TEST_FUNCTION_ARN] },
    });
  });

  it('should create one with its policy and tags', async () => {
    const response = await callRoute(routes, '/code-signing-configs', 'POST', {
      description: 'Releases',
      signingProfileVersionArns: [PROFILE_ARN],
      untrustedArtifactPolicy: 'Enforce',
      tags: { team: 'orders' },
    });

    expect(response.status).toBe(201);
    expect(lambdaMock.commandCalls(CreateCodeSigningConfigCommand)[0]?.args[0].input).toEqual({
      Description: 'Releases',
      AllowedPublishers: { SigningProfileVersionArns: [PROFILE_ARN] },
      CodeSigningPolicies: { UntrustedArtifactOnDeployment: 'Enforce' },
      Tags: { team: 'orders' },
    });
  });

  it.each([
    ['no signing profile', []],
    ['a profile ARN without a version', [PROFILE_ARN.slice(0, PROFILE_ARN.lastIndexOf('/'))]],
  ])('should refuse %s', async (_case, signingProfileVersionArns) => {
    const response = await callRoute(routes, '/code-signing-configs', 'POST', {
      signingProfileVersionArns,
      untrustedArtifactPolicy: 'Warn',
    });

    expect(response.status).toBe(400);
  });
});

describe('the code signing configuration of a function', () => {
  it('should answer null when deployments are not checked', async () => {
    lambdaMock
      .on(GetFunctionCodeSigningConfigCommand)
      .resolves({ FunctionName: TEST_FUNCTION_NAME, CodeSigningConfigArn: undefined });

    const response = await callRoute(routes, FUNCTION_PATH);

    expect(response.body).toEqual({ codeSigningConfig: null });
  });

  it('should attach a configuration and remove it with null', async () => {
    await callRoute(routes, FUNCTION_PATH, 'PUT', { codeSigningConfigArn: CONFIG_ARN });
    const response = await callRoute(routes, FUNCTION_PATH, 'PUT', { codeSigningConfigArn: null });

    expect(response.status).toBe(204);
    expect(lambdaMock.commandCalls(PutFunctionCodeSigningConfigCommand)).toHaveLength(1);
    expect(lambdaMock.commandCalls(DeleteFunctionCodeSigningConfigCommand)).toHaveLength(1);
  });
});
