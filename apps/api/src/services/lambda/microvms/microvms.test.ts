import { CreateRoleCommand, IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import {
  CreateMicrovmAuthTokenCommand,
  CreateMicrovmImageCommand,
  GetMicrovmImageCommand,
  LambdaMicrovmsClient,
  ListMicrovmImageVersionsCommand,
  ListTagsCommand,
  RunMicrovmCommand,
  TagResourceCommand,
  UpdateMicrovmImageCommand,
} from '@aws-sdk/client-lambda-microvms';
import { mockClient } from 'aws-sdk-client-mock';
import { apiError } from '../lambda-common.js';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  callRoute,
  createTestLambdaContext,
  TEST_ACCOUNT_ID,
  TEST_REGION,
  TEST_ROLE_ARN,
  withApiErrors,
} from '../lambda-test-context.js';
import { createTagsRoutes } from '../tags/routes.js';
import { createMicrovmsRoutes } from './routes.js';

const microvmsMock = mockClient(LambdaMicrovmsClient);
const iamMock = mockClient(IAMClient);
const context = createTestLambdaContext();
const routes = withApiErrors(createMicrovmsRoutes(context));

const IMAGE = 'greeter';
const IMAGE_ARN = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:microvm-image:${IMAGE}`;
const BASE_IMAGE_ARN = `arn:aws:lambda:${TEST_REGION}:aws:microvm-image:al2023-1`;
const CREATED_AT = new Date('2026-12-18T08:00:00.000Z');
const MICROVM_ID = 'microvm-00000000-0000-0000-0000-000000000001';
const SERVER_PORT = 8080;
const CONNECTOR_ARN = `arn:aws:lambda:${TEST_REGION}:${TEST_ACCOUNT_ID}:network-connector:nc-1`;

function versionItem(imageVersion: string) {
  return {
    imageArn: IMAGE_ARN,
    imageVersion,
    baseImageArn: BASE_IMAGE_ARN,
    buildRoleArn: TEST_ROLE_ARN,
    codeArtifact: { uri: 's3://code/server.zip' },
    state: 'SUCCESSFUL' as const,
    status: 'ACTIVE' as const,
    createdAt: CREATED_AT,
  };
}

describe('Lambda MicroVM routes', () => {
  beforeEach(() => {
    microvmsMock.reset();
    iamMock.reset();
  });

  it('should create an image with a build role that reads its code package', async () => {
    iamMock.on(CreateRoleCommand).resolves({
      Role: { Arn: TEST_ROLE_ARN, RoleName: 'r', Path: '/', RoleId: 'id', CreateDate: new Date() },
    });
    microvmsMock.on(CreateMicrovmImageCommand).resolves({
      imageArn: IMAGE_ARN,
      name: IMAGE,
      state: 'CREATING',
      createdAt: CREATED_AT,
      imageVersion: '1.0',
      baseImageArn: BASE_IMAGE_ARN,
      buildRoleArn: TEST_ROLE_ARN,
      codeArtifact: { uri: 's3://code/server.zip' },
    });

    const response = await callRoute(routes, '/microvm-images', 'POST', {
      name: IMAGE,
      baseImageArn: BASE_IMAGE_ARN,
      codeUri: 's3://code/server.zip',
      buildRole: { type: 'create' },
      environment: { GREETING: 'hi' },
      allOsCapabilities: true,
      minimumMemoryInMiB: 4096,
    });

    expect(response.status).toBe(201);
    expect(response.body?.image).toMatchObject({ name: IMAGE, state: 'CREATING' });
    const policy = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input.PolicyDocument;
    expect(policy).toContain('arn:aws:s3:::code/server.zip');
    expect(microvmsMock.commandCalls(CreateMicrovmImageCommand)[0]?.args[0].input).toMatchObject({
      name: IMAGE,
      buildRoleArn: TEST_ROLE_ARN,
      codeArtifact: { uri: 's3://code/server.zip' },
      environmentVariables: { GREETING: 'hi' },
      additionalOsCapabilities: ['ALL'],
      resources: [{ minimumMemoryInMiB: 4096 }],
    });
  });

  it('should refuse code that is not an S3 object', async () => {
    const response = await callRoute(routes, '/microvm-images', 'POST', {
      name: IMAGE,
      baseImageArn: BASE_IMAGE_ARN,
      codeUri: 'https://example.com/server.zip',
      buildRole: { type: 'create' },
    });

    expect(response.status).toBe(400);
    expect(microvmsMock.commandCalls(CreateMicrovmImageCommand)).toHaveLength(0);
  });

  it('should answer 404 for an image name the emulator does not know', async () => {
    // The emulator treats an unknown name as a malformed ARN
    const unknownName = apiError('ValidationException', 400, 'Invalid ARN format: missing');
    microvmsMock.on(GetMicrovmImageCommand).rejects(unknownName);
    microvmsMock.on(ListMicrovmImageVersionsCommand).rejects(unknownName);

    const response = await callRoute(routes, '/microvm-images/missing');

    expect(response.status).toBe(404);
    expect(response.body).toMatchObject({
      error: { message: 'The MicroVM image missing does not exist.' },
    });
  });

  it('should list the versions of an image newest first', async () => {
    microvmsMock.on(GetMicrovmImageCommand).resolves({
      imageArn: IMAGE_ARN,
      name: IMAGE,
      state: 'UPDATED',
      createdAt: CREATED_AT,
    });
    microvmsMock.on(ListMicrovmImageVersionsCommand).resolves({
      items: [versionItem('2.0'), versionItem('10.0'), versionItem('1.0')],
    });

    const response = await callRoute(routes, `/microvm-images/${IMAGE}`);

    const image = response.body?.image as { versions: { version: string }[] };
    expect(image.versions.map((version) => version.version)).toEqual(['10.0', '2.0', '1.0']);
  });

  it('should run a MicroVM with shell access and a VPC connector at its loopback address', async () => {
    microvmsMock.on(RunMicrovmCommand).resolves({
      microvmId: MICROVM_ID,
      state: 'PENDING',
      endpoint: '0.0.0.0:10501',
      imageArn: IMAGE_ARN,
      imageVersion: '1.0',
      maximumDurationInSeconds: 900,
      startedAt: CREATED_AT,
      egressNetworkConnectors: [CONNECTOR_ARN],
    });

    const response = await callRoute(routes, '/microvms', 'POST', {
      imageName: IMAGE,
      shellAccess: true,
      networkConnectorArn: CONNECTOR_ARN,
      idlePolicy: {
        maxIdleDurationSeconds: 60,
        suspendedDurationSeconds: 300,
        autoResumeEnabled: true,
      },
    });

    expect(response.status).toBe(201);
    expect(response.body?.microvm).toMatchObject({
      id: MICROVM_ID,
      url: 'https://127.0.0.1:10501',
      imageName: IMAGE,
      networkConnectorArn: CONNECTOR_ARN,
    });
    const connector = `arn:aws:lambda:${TEST_REGION}:aws:network-connector:aws-network-connector`;
    expect(microvmsMock.commandCalls(RunMicrovmCommand)[0]?.args[0].input).toMatchObject({
      imageIdentifier: IMAGE,
      ingressNetworkConnectors: [`${connector}:HTTP_INGRESS`, `${connector}:SHELL_INGRESS`],
      egressNetworkConnectors: [CONNECTOR_ARN],
      idlePolicy: {
        maxIdleDurationSeconds: 60,
        suspendedDurationSeconds: 300,
        autoResumeEnabled: true,
      },
    });
  });

  it('should create a token for one port, or for every port without one', async () => {
    microvmsMock
      .on(CreateMicrovmAuthTokenCommand)
      .resolves({ authToken: { 'X-aws-proxy-auth': 'secret' } });

    const onePort = await callRoute(routes, `/microvms/${MICROVM_ID}/auth-tokens`, 'POST', {
      expirationInMinutes: 5,
      port: SERVER_PORT,
    });
    await callRoute(routes, `/microvms/${MICROVM_ID}/auth-tokens`, 'POST', {
      expirationInMinutes: 5,
    });

    expect(onePort.body).toEqual({ headers: { 'X-aws-proxy-auth': 'secret' } });
    const calls = microvmsMock.commandCalls(CreateMicrovmAuthTokenCommand);
    expect(calls.map((call) => call.args[0].input.allowedPorts)).toEqual([
      [{ port: SERVER_PORT }],
      [{ allPorts: {} }],
    ]);
  });

  describe('a new version', () => {
    const INTERNET_ARN = `arn:aws:lambda:${TEST_REGION}:aws:network-connector:aws-network-connector:INTERNET_EGRESS`;
    const SECOND_CONNECTOR_ARN = `${CONNECTOR_ARN}2`;
    const KEPT = {
      logging: { cloudWatch: { logGroup: '/greeter' } },
      hooks: { port: 9000, microvmHooks: { run: 'ENABLED' as const } },
      cpuConfigurations: [{ architecture: 'ARM_64' as const }],
    };
    const SETTINGS = {
      baseImageArn: BASE_IMAGE_ARN,
      codeUri: 's3://code/server-v2.zip',
      buildRoleArn: TEST_ROLE_ARN,
    };

    function useVersions(egressNetworkConnectors: string[]): void {
      microvmsMock.on(ListMicrovmImageVersionsCommand).resolves({
        items: [versionItem('1.0'), { ...versionItem('2.0'), ...KEPT, egressNetworkConnectors }],
      });
      microvmsMock.on(UpdateMicrovmImageCommand).resolves({} as never);
    }

    it.each([
      ['the same connector', CONNECTOR_ARN, [CONNECTOR_ARN, SECOND_CONNECTOR_ARN]],
      ['another connector', `${CONNECTOR_ARN}3`, [`${CONNECTOR_ARN}3`, SECOND_CONNECTOR_ARN]],
      ['the internet', undefined, undefined],
    ])('should keep what the form does not have, with %s', async (_choice, arn, expected) => {
      useVersions([CONNECTOR_ARN, SECOND_CONNECTOR_ARN]);

      const response = await callRoute(routes, `/microvm-images/${IMAGE}`, 'PUT', {
        ...SETTINGS,
        networkConnectorArn: arn,
        loaded: { latestVersion: '2.0' },
      });

      expect(response.status).toBe(204);
      const input = microvmsMock.commandCalls(UpdateMicrovmImageCommand)[0]?.args[0].input;
      expect(input).toMatchObject({ codeArtifact: { uri: SETTINGS.codeUri }, ...KEPT });
      expect(input?.egressNetworkConnectors).toEqual(expected);
    });

    it('should replace the internet egress with the chosen connector', async () => {
      useVersions([INTERNET_ARN]);

      await callRoute(routes, `/microvm-images/${IMAGE}`, 'PUT', {
        ...SETTINGS,
        networkConnectorArn: CONNECTOR_ARN,
      });

      const input = microvmsMock.commandCalls(UpdateMicrovmImageCommand)[0]?.args[0].input;
      expect(input?.egressNetworkConnectors).toEqual([CONNECTOR_ARN]);
    });

    it('should be refused when the form started from an older version', async () => {
      useVersions([]);

      const response = await callRoute(routes, `/microvm-images/${IMAGE}`, 'PUT', {
        ...SETTINGS,
        loaded: { latestVersion: '1.0' },
      });

      expect(response).toMatchObject({
        status: 409,
        body: { error: { code: 'ChangedSinceOpened' } },
      });
      expect(microvmsMock.commandCalls(UpdateMicrovmImageCommand)).toHaveLength(0);
    });
  });

  it('should tag a MicroVM image with the MicroVM tagging operations', async () => {
    microvmsMock.on(ListTagsCommand).resolves({ Tags: { old: '1' } });
    microvmsMock.on(TagResourceCommand).resolves({});
    const tagRoutes = withApiErrors(createTagsRoutes(context));

    const response = await callRoute(
      tagRoutes,
      `/resource-tags/${encodeURIComponent(IMAGE_ARN)}`,
      'PUT',
      {
        tags: { old: '1', team: 'vm' },
      },
    );

    expect(response.status).toBe(204);
    expect(microvmsMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      Resource: IMAGE_ARN,
      Tags: { team: 'vm' },
    });
  });
});
