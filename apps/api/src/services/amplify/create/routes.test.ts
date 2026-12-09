import {
  AmplifyClient,
  BadRequestException,
  CreateAppCommand,
  CreateBranchCommand,
  DeleteAppCommand,
  StartJobCommand,
} from '@aws-sdk/client-amplify';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import type { GitAppDto } from './create-service.js';
import { createCreateRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const DEFAULT_RULE = { source: '/<*>', target: '/index.html', status: '404-200' };
const REPOSITORY = 'https://github.com/example/site';
const STARTED = new Date('2026-12-09T10:00:00.000Z');
const amplifyMock = mockClient(AmplifyClient);

type Body = Partial<GitAppDto> & { error?: { code: string; message: string } };

function call(path: string, body: unknown) {
  return callRoute<Body>(createTestApp(createCreateRoutes), path, 'POST', body);
}

function duplicateBranch(): BadRequestException {
  return new BadRequestException({
    message: 'Failed to create branch. The branch staging already exists for the app.',
    $metadata: { httpStatusCode: 400 },
  });
}

beforeEach(() => {
  amplifyMock.reset();
  amplifyMock.on(CreateAppCommand).callsFake((input: { name: string; repository?: string }) => ({
    app: { appId: APP_ID, name: input.name, repository: input.repository },
  }));
  amplifyMock.on(CreateBranchCommand).callsFake((input: { branchName: string }) => ({
    branch: { branchName: input.branchName, displayName: input.branchName.replace('/', '-') },
  }));
  amplifyMock.on(DeleteAppCommand).resolves({});
});

describe('POST /create/manual', () => {
  it('should create the app with the default rewrite rule and its branch', async () => {
    // Act
    const { status, body } = await call('/create/manual', {
      appName: 'app1234',
      branchName: 'staging',
    });

    // Assert
    expect(status).toBe(201);
    expect(body?.app).toMatchObject({ appId: APP_ID, name: 'app1234' });
    expect(body?.branch).toMatchObject({
      branchName: 'staging',
      siteUrl: `http://staging.${APP_ID}.localhost:8787/`,
    });
    expect(amplifyMock.commandCalls(CreateAppCommand)[0]?.args[0].input).toEqual({
      name: 'app1234',
      customRules: [DEFAULT_RULE],
    });
    expect(amplifyMock.commandCalls(CreateBranchCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'staging',
    });
  });

  it('should delete the app again and answer 409 when the branch cannot be created', async () => {
    // Arrange
    amplifyMock.on(CreateBranchCommand).rejects(duplicateBranch());

    // Act
    const { status } = await call('/create/manual', { appName: 'app1234', branchName: 'staging' });

    // Assert
    expect(status).toBe(409);
    expect(amplifyMock.commandCalls(DeleteAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
    });
  });

  it('should answer the branch error when deleting the app fails too', async () => {
    // Arrange
    amplifyMock.on(CreateBranchCommand).rejects(duplicateBranch());
    amplifyMock.on(DeleteAppCommand).rejects(new Error('Delete failed.'));

    // Act
    const { status, body } = await call('/create/manual', {
      appName: 'app1234',
      branchName: 'staging',
    });

    // Assert
    expect(status).toBe(409);
    expect(body?.error?.message).toContain('already exists');
  });

  it.each([
    ['an empty app name', { appName: ' ', branchName: 'staging' }],
    ['a branch name with a space', { appName: 'app1234', branchName: 'my branch' }],
    ['a missing branch name', { appName: 'app1234' }],
  ])('should answer 400 for %s', async (_case, body) => {
    // Act
    const { status, body: response } = await call('/create/manual', body);

    // Assert
    expect(status).toBe(400);
    expect(response?.error?.code).toBe('VALIDATION_ERROR');
    expect(amplifyMock.calls()).toHaveLength(0);
  });
});

describe('POST /create/git', () => {
  beforeEach(() => {
    amplifyMock.on(StartJobCommand).resolves({
      jobSummary: {
        jobId: '1',
        status: 'PENDING',
        jobType: 'RELEASE',
        commitId: '',
        commitMessage: '',
        startTime: STARTED,
      },
    } as never);
  });

  it('should create the repository app, its branch and start the first build', async () => {
    // Act
    const { status, body } = await call('/create/git', {
      appName: 'site',
      repository: REPOSITORY,
      branchName: 'feature/login',
      monorepoRoot: 'apps/web',
      buildSpec: 'version: 1\n',
      environmentVariables: { API_URL: 'https://api.example.com' },
      iamServiceRoleArn: 'arn:aws:iam::000000000000:role/amplify-build',
      enableAutoBuild: true,
    });

    // Assert
    expect(status).toBe(201);
    expect(body?.app).toMatchObject({ appId: APP_ID, repository: REPOSITORY });
    expect(body?.branch?.branchName).toBe('feature/login');
    expect(body?.job).toMatchObject({
      jobId: '1',
      status: 'PENDING',
      commitId: null,
      startTime: STARTED.toISOString(),
    });
    expect(amplifyMock.commandCalls(CreateAppCommand)[0]?.args[0].input).toEqual({
      name: 'site',
      repository: REPOSITORY,
      platform: 'WEB',
      buildSpec: 'version: 1\n',
      environmentVariables: {
        API_URL: 'https://api.example.com',
        AMPLIFY_MONOREPO_APP_ROOT: 'apps/web',
      },
      iamServiceRoleArn: 'arn:aws:iam::000000000000:role/amplify-build',
      enableBranchAutoBuild: true,
      customRules: [DEFAULT_RULE],
    });
    expect(amplifyMock.commandCalls(CreateBranchCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'feature/login',
      enableAutoBuild: true,
    });
    expect(amplifyMock.commandCalls(StartJobCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'feature/login',
      jobType: 'RELEASE',
    });
  });

  it('should send no environment variables when there are none', async () => {
    // Act
    await call('/create/git', { appName: 'site', repository: REPOSITORY, branchName: 'main' });

    // Assert
    const input = amplifyMock.commandCalls(CreateAppCommand)[0]?.args[0].input;
    expect(input?.environmentVariables).toBeUndefined();
  });

  it('should delete the app again when the first build cannot start', async () => {
    // Arrange
    amplifyMock
      .on(StartJobCommand)
      .rejects(
        new BadRequestException({ message: 'Start failed.', $metadata: { httpStatusCode: 400 } }),
      );

    // Act
    const { status, body } = await call('/create/git', {
      appName: 'site',
      repository: REPOSITORY,
      branchName: 'main',
    });

    // Assert
    expect(status).toBe(400);
    expect(body?.error?.message).toBe('Start failed.');
    expect(amplifyMock.commandCalls(DeleteAppCommand)).toHaveLength(1);
  });

  it.each([
    ['an http repository URL', { repository: 'http://github.com/example/site' }],
    ['an SSH repository address', { repository: 'git@github.com:example/site.git' }],
    ['a variable name with a dash', { environmentVariables: { 'API-URL': 'x' } }],
    ['a service role that is not a role ARN', { iamServiceRoleArn: 'amplify-build' }],
    ['an empty monorepo root', { monorepoRoot: ' ' }],
  ])('should answer 400 for %s', async (_case, override) => {
    // Act
    const { status } = await call('/create/git', {
      appName: 'site',
      repository: REPOSITORY,
      branchName: 'main',
      ...override,
    });

    // Assert
    expect(status).toBe(400);
    expect(amplifyMock.calls()).toHaveLength(0);
  });
});
