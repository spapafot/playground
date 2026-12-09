import {
  AmplifyClient,
  GetAppCommand,
  ListBranchesCommand,
  NotFoundException,
  UpdateAppCommand,
  UpdateBranchCommand,
} from '@aws-sdk/client-amplify';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AppDto, BranchDto } from '../amplify-mappers.js';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import { createSettingsRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/amplify-console';
const amplifyMock = mockClient(AmplifyClient);

interface Body {
  app?: AppDto;
  branch?: BranchDto;
  error?: { code: string; message: string };
}

function call(path: string, body: unknown) {
  return callRoute<Body>(createTestApp(createSettingsRoutes), path, 'PATCH', body);
}

function branchPath(branchName: string): string {
  return `/apps/${APP_ID}/branches/${encodeURIComponent(branchName)}`;
}

beforeEach(() => {
  amplifyMock.reset();
});

describe('Amplify general settings route', () => {
  it('should update the app name, description and service role', async () => {
    // Arrange
    amplifyMock.on(UpdateAppCommand).resolves({
      app: { appId: APP_ID, name: 'renamed', iamServiceRoleArn: ROLE_ARN } as never,
    });

    // Act
    const { status, body } = await call(`/apps/${APP_ID}`, {
      name: ' renamed ',
      description: 'site',
      iamServiceRoleArn: ROLE_ARN,
    });

    // Assert
    expect(status).toBe(200);
    expect(body?.app).toMatchObject({ name: 'renamed', iamServiceRoleArn: ROLE_ARN });
    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      name: 'renamed',
      description: 'site',
      iamServiceRoleArn: ROLE_ARN,
    });
  });

  it('should remove the service role when it is null', async () => {
    amplifyMock.on(UpdateAppCommand).resolves({ app: { appId: APP_ID } as never });

    await call(`/apps/${APP_ID}`, { iamServiceRoleArn: null });

    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      iamServiceRoleArn: '',
    });
  });

  it('should update the repository of a Git app', async () => {
    // Arrange
    amplifyMock
      .on(GetAppCommand)
      .resolves({ app: { appId: APP_ID, repository: 'https://github.com/o/old' } as never });
    amplifyMock.on(UpdateAppCommand).resolves({ app: { appId: APP_ID } as never });

    // Act
    const { status } = await call(`/apps/${APP_ID}`, { repository: 'https://github.com/o/new' });

    // Assert
    expect(status).toBe(200);
    expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      repository: 'https://github.com/o/new',
    });
  });

  it('should refuse a repository for an app deployed without Git', async () => {
    amplifyMock.on(GetAppCommand).resolves({ app: { appId: APP_ID, repository: '' } as never });

    const { status, body } = await call(`/apps/${APP_ID}`, {
      repository: 'https://github.com/o/new',
    });

    expect(status).toBe(400);
    expect(body?.error?.message).toBe('This app was deployed without Git and has no repository.');
    expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
  });

  it('should refuse an empty change, an empty name and a role that is not an ARN', async () => {
    const empty = await call(`/apps/${APP_ID}`, {});
    const name = await call(`/apps/${APP_ID}`, { name: '  ' });
    const role = await call(`/apps/${APP_ID}`, { iamServiceRoleArn: 'admin' });

    expect([empty.status, name.status, role.status]).toEqual([400, 400, 400]);
  });
});

describe('Amplify branch settings route', () => {
  it('should update a branch whose name holds a slash', async () => {
    // Arrange
    amplifyMock.on(UpdateBranchCommand).resolves({
      branch: {
        branchName: 'feature/x',
        displayName: 'feature-x',
        stage: 'BETA',
        enableSkewProtection: true,
      } as never,
    });

    // Act
    const { status, body } = await call(branchPath('feature/x'), {
      stage: 'BETA',
      framework: 'React',
      enableAutoBuild: false,
      enableSkewProtection: true,
      enablePerformanceMode: true,
    });

    // Assert
    expect(status).toBe(200);
    expect(body?.branch).toMatchObject({
      branchName: 'feature/x',
      stage: 'BETA',
      enableSkewProtection: true,
      siteUrl: `http://feature-x.${APP_ID}.localhost:8787/`,
    });
    expect(amplifyMock.commandCalls(UpdateBranchCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'feature/x',
      stage: 'BETA',
      framework: 'React',
      enableAutoBuild: false,
      enableSkewProtection: true,
      enablePerformanceMode: true,
    });
  });

  it('should change the URL prefix when no other branch uses it', async () => {
    // Arrange
    amplifyMock.on(ListBranchesCommand).resolves({
      branches: [
        { branchName: 'main', displayName: 'main' },
        { branchName: 'dev', displayName: 'dev' },
      ] as never,
    });
    amplifyMock
      .on(UpdateBranchCommand)
      .resolves({ branch: { branchName: 'dev', displayName: 'preview' } as never });

    // Act
    const { status } = await call(branchPath('dev'), { displayName: 'preview' });

    // Assert
    expect(status).toBe(200);
    expect(amplifyMock.commandCalls(UpdateBranchCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'dev',
      displayName: 'preview',
    });
  });

  it('should refuse a URL prefix another branch uses, in any case', async () => {
    amplifyMock.on(ListBranchesCommand).resolves({
      branches: [
        { branchName: 'main', displayName: 'main' },
        { branchName: 'dev', displayName: 'dev' },
      ] as never,
    });

    const { status, body } = await call(branchPath('dev'), { displayName: 'MAIN' });

    expect(status).toBe(409);
    expect(body?.error?.message).toBe('The URL prefix MAIN is taken by the branch main.');
    expect(amplifyMock.commandCalls(UpdateBranchCommand)).toHaveLength(0);
  });

  it('should refuse a URL prefix that cannot be a host label', async () => {
    const slash = await call(branchPath('dev'), { displayName: 'bad/name' });
    const dash = await call(branchPath('dev'), { displayName: '-dev' });

    expect(slash.status).toBe(400);
    expect(dash.status).toBe(400);
  });

  it('should answer 404 for a branch that does not exist', async () => {
    amplifyMock.on(UpdateBranchCommand).rejects(
      new NotFoundException({
        message: 'Branch nope not found.',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    const { status } = await call(branchPath('nope'), { enableAutoBuild: true });

    expect(status).toBe(404);
  });
});
