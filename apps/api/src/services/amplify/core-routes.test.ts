import {
  AmplifyClient,
  BadRequestException,
  CreateAppCommand,
  CreateBranchCommand,
  DeleteAppCommand,
  GetAppCommand,
  GetBranchCommand,
  ListAppsCommand,
  ListBranchesCommand,
  NotFoundException,
} from '@aws-sdk/client-amplify';
import { ListTopicsCommand, SNSClient } from '@aws-sdk/client-sns';
import { ListWebACLsCommand, WAFV2Client } from '@aws-sdk/client-wafv2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppDto, BranchDto } from './amplify-mappers.js';
import { callRoute, createTestApp } from './amplify-test-utils.js';
import { createCoreRoutes } from './core-routes.js';

const APP_ID = 'd1a2b3c4';
const amplifyMock = mockClient(AmplifyClient);
// Delete app also clears the app's notification topics and firewall
const snsMock = mockClient(SNSClient);
const wafMock = mockClient(WAFV2Client);

interface Body {
  apps?: AppDto[];
  app?: AppDto;
  branches?: BranchDto[];
  branch?: BranchDto;
  error?: { code: string; message: string };
}

function call(path: string, method = 'GET', body?: unknown) {
  return callRoute<Body>(createTestApp(createCoreRoutes), path, method, body);
}

beforeEach(() => {
  amplifyMock.reset();
  snsMock.reset();
  wafMock.reset();
  snsMock.on(ListTopicsCommand).resolves({ Topics: [] });
  wafMock.on(ListWebACLsCommand).resolves({ WebACLs: [] });
});

describe('Amplify core routes', () => {
  it('should list every page of apps', async () => {
    // Arrange
    amplifyMock
      .on(ListAppsCommand)
      .resolvesOnce({ apps: [{ appId: 'a1', name: 'first' } as never], nextToken: 'next' })
      .resolvesOnce({ apps: [{ appId: 'a2', name: 'second' } as never] });

    // Act
    const { status, body } = await call('/apps');

    // Assert
    expect(status).toBe(200);
    expect(body?.apps?.map((app) => app.name)).toEqual(['first', 'second']);
  });

  it('should create an app with the default rewrite rule of the console', async () => {
    // Arrange
    amplifyMock.on(CreateAppCommand).resolves({ app: { appId: APP_ID, name: 'app1234' } as never });

    // Act
    const { status, body } = await call('/apps', 'POST', { name: 'app1234' });

    // Assert
    expect(status).toBe(201);
    expect(body?.app?.appId).toBe(APP_ID);
    expect(amplifyMock.commandCalls(CreateAppCommand)[0]?.args[0].input).toEqual({
      name: 'app1234',
      customRules: [{ source: '/<*>', target: '/index.html', status: '404-200' }],
    });
  });

  it('should return the app with dates as ISO strings and no credentials', async () => {
    // Arrange
    amplifyMock.on(GetAppCommand, { appId: APP_ID }).resolves({
      app: {
        appId: APP_ID,
        name: 'app1234',
        createTime: new Date('2026-12-08T10:00:00Z'),
        enableBasicAuth: true,
        basicAuthCredentials: 'hashed',
        customRules: [{ source: '/<*>', target: '/index.html', status: '404-200' }],
        cacheConfig: { type: 'AMPLIFY_MANAGED_NO_COOKIES' },
      } as never,
    });

    // Act
    const { body } = await call(`/apps/${APP_ID}`);

    // Assert
    expect(body?.app).toMatchObject({
      appId: APP_ID,
      name: 'app1234',
      createTime: '2026-12-08T10:00:00.000Z',
      enableBasicAuth: true,
      customRules: [{ source: '/<*>', target: '/index.html', status: '404-200', condition: null }],
      cacheConfigType: 'AMPLIFY_MANAGED_NO_COOKIES',
    });
    expect(JSON.stringify(body)).not.toContain('hashed');
  });

  it('should answer 404 for an app that does not exist', async () => {
    amplifyMock
      .on(GetAppCommand)
      .rejects(
        new NotFoundException({ message: 'App not found', $metadata: { httpStatusCode: 404 } }),
      );

    const { status } = await call('/apps/missing');

    expect(status).toBe(404);
  });

  it('should delete an app', async () => {
    amplifyMock.on(DeleteAppCommand).resolves({});

    const { status } = await call(`/apps/${APP_ID}`, 'DELETE');

    expect(status).toBe(204);
    expect(amplifyMock.commandCalls(DeleteAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
    });
  });

  it('should list branches with the site URL of each', async () => {
    // Arrange
    amplifyMock.on(ListBranchesCommand).resolves({
      branches: [
        { branchName: 'feature/x', displayName: 'feature-x', totalNumberOfJobs: '2' } as never,
      ],
    });

    // Act
    const { body } = await call(`/apps/${APP_ID}/branches`);

    // Assert
    expect(body?.branches?.[0]).toMatchObject({
      branchName: 'feature/x',
      displayName: 'feature-x',
      totalNumberOfJobs: 2,
      siteUrl: `http://feature-x.${APP_ID}.localhost:8787/`,
    });
  });

  it('should read a branch whose name holds a slash', async () => {
    amplifyMock
      .on(GetBranchCommand, { appId: APP_ID, branchName: 'feature/x' })
      .resolves({ branch: { branchName: 'feature/x', displayName: 'feature-x' } as never });

    const { body } = await call(`/apps/${APP_ID}/branches/${encodeURIComponent('feature/x')}`);

    expect(body?.branch?.branchName).toBe('feature/x');
  });

  it('should create a branch and answer 201', async () => {
    // Arrange
    amplifyMock
      .on(CreateBranchCommand)
      .resolves({ branch: { branchName: 'staging', displayName: 'staging' } as never });

    // Act
    const { status } = await call(`/apps/${APP_ID}/branches`, 'POST', {
      branchName: 'staging',
      stage: 'PRODUCTION',
    });

    // Assert
    expect(status).toBe(201);
    expect(amplifyMock.commandCalls(CreateBranchCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'staging',
      stage: 'PRODUCTION',
    });
  });

  it('should answer 409 when the branch already exists', async () => {
    amplifyMock.on(CreateBranchCommand).rejects(
      new BadRequestException({
        message: 'Failed to create branch. The branch staging already exists for the app.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    const { status } = await call(`/apps/${APP_ID}/branches`, 'POST', { branchName: 'staging' });

    expect(status).toBe(409);
  });

  it('should refuse a branch without a name', async () => {
    const { status, body } = await call(`/apps/${APP_ID}/branches`, 'POST', { branchName: ' ' });

    expect(status).toBe(400);
    expect(body?.error?.code).toBe('VALIDATION_ERROR');
  });
});
