import {
  AmplifyClient,
  GetAppCommand,
  ListBranchesCommand,
  UpdateAppCommand,
  UpdateBranchCommand,
  type Branch,
} from '@aws-sdk/client-amplify';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoute, createTestApp } from '../amplify-test-utils.js';
import type { AccessControlDto } from './access-control-service.js';
import { createHostingRoutes } from './routes.js';

const APP_ID = 'd1a2b3c4';
const HASH = 'gbyM+5bwcc3+XfYw9fkNSQzqLM77+Qm1the0M+ufGT8=';
const amplifyMock = mockClient(AmplifyClient);

interface Body {
  accessControl?: AccessControlDto;
  error?: { code: string; message: string };
}

function call(method: string, body?: unknown) {
  return callRoute<Body>(
    createTestApp(createHostingRoutes),
    `/apps/${APP_ID}/access`,
    method,
    body,
  );
}

function givenApp(app: { enableBasicAuth?: boolean; basicAuthCredentials?: string } = {}) {
  amplifyMock.on(GetAppCommand).resolves({ app: { appId: APP_ID, ...app } as never });
}

function givenBranches(branches: Partial<Branch>[]) {
  amplifyMock.on(ListBranchesCommand).resolves({ branches: branches as never });
}

function updateBranchInputs() {
  return amplifyMock.commandCalls(UpdateBranchCommand).map((call) => call.args[0].input);
}

/** The access control that a page was opened with, with branches of their own setting. */
function loadedAccess(restrictedByBranch: Record<string, boolean>): AccessControlDto {
  return {
    allBranches: false,
    appHasCredentials: false,
    branches: Object.entries(restrictedByBranch).map(([branchName, restricted]) => ({
      branchName,
      restricted,
      hasCredentials: restricted,
    })),
  };
}

beforeEach(() => {
  amplifyMock.reset();
  amplifyMock.on(UpdateAppCommand).resolves({});
  amplifyMock.on(UpdateBranchCommand).resolves({});
});

describe('Amplify access control routes', () => {
  describe('GET /apps/:appId/access', () => {
    it('should report each branch setting without sending the stored hash', async () => {
      // Arrange
      givenApp();
      givenBranches([
        { branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH },
        { branchName: 'dev', enableBasicAuth: false },
      ]);

      // Act
      const { status, body } = await call('GET');

      // Assert
      expect(status).toBe(200);
      expect(body?.accessControl).toEqual({
        allBranches: false,
        appHasCredentials: false,
        branches: [
          { branchName: 'main', restricted: true, hasCredentials: true },
          { branchName: 'dev', restricted: false, hasCredentials: false },
        ],
      });
      expect(JSON.stringify(body)).not.toContain(HASH);
    });
  });

  describe('PUT /apps/:appId/access for each branch', () => {
    it('should send base64 credentials and turn an app-wide password off', async () => {
      // Arrange
      givenApp({ enableBasicAuth: true, basicAuthCredentials: HASH });
      givenBranches([{ branchName: 'main', enableBasicAuth: false }]);

      // Act
      const { status } = await call('PUT', {
        allBranches: false,
        branches: [{ branchName: 'main', restricted: true, username: 'alice', password: 'pw' }],
      });

      // Assert
      expect(status).toBe(200);
      expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
        appId: APP_ID,
        enableBasicAuth: false,
      });
      expect(updateBranchInputs()).toEqual([
        {
          appId: APP_ID,
          branchName: 'main',
          enableBasicAuth: true,
          basicAuthCredentials: Buffer.from('alice:pw').toString('base64'),
        },
      ]);
    });

    it('should keep stored credentials when a branch gets no new password', async () => {
      // Arrange
      givenApp();
      givenBranches([
        { branchName: 'main', enableBasicAuth: false, basicAuthCredentials: HASH },
        { branchName: 'dev', enableBasicAuth: true, basicAuthCredentials: HASH },
      ]);

      // Act
      const { status } = await call('PUT', {
        allBranches: false,
        branches: [
          { branchName: 'main', restricted: true },
          { branchName: 'dev', restricted: true },
        ],
      });

      // Assert
      expect(status).toBe(200);
      expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
      expect(updateBranchInputs()).toEqual([
        { appId: APP_ID, branchName: 'main', enableBasicAuth: true },
      ]);
    });

    it('should refuse a restricted branch without credentials when none are stored', async () => {
      // Arrange
      givenApp();
      givenBranches([
        { branchName: 'main', enableBasicAuth: false },
        { branchName: 'dev', enableBasicAuth: false },
      ]);

      // Act
      const { status, body } = await call('PUT', {
        allBranches: false,
        branches: [
          { branchName: 'main', restricted: true, username: 'alice', password: 'pw' },
          { branchName: 'dev', restricted: true },
        ],
      });

      // Assert
      expect(status).toBe(400);
      expect(body?.error?.message).toBe('Enter a username and password for dev.');
      expect(updateBranchInputs()).toEqual([]);
    });

    it('should leave the branches alone that the save does not name', async () => {
      // Arrange: main was made restricted after the page was opened
      givenApp();
      givenBranches([
        { branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH },
        { branchName: 'dev', enableBasicAuth: true, basicAuthCredentials: HASH },
      ]);

      // Act
      const { status } = await call('PUT', {
        allBranches: false,
        branches: [{ branchName: 'dev', restricted: false }],
        loaded: loadedAccess({ main: false, dev: true }),
      });

      // Assert
      expect(status).toBe(200);
      expect(updateBranchInputs()).toEqual([
        { appId: APP_ID, branchName: 'dev', enableBasicAuth: false },
      ]);
    });

    it('should refuse a save when the app password or the saved branch changed', async () => {
      // Arrange
      const input = {
        allBranches: false,
        branches: [{ branchName: 'main', restricted: true, username: 'alice', password: 'pw' }],
        loaded: loadedAccess({ main: false }),
      };

      // Act
      givenApp({ enableBasicAuth: true, basicAuthCredentials: HASH });
      givenBranches([{ branchName: 'main', enableBasicAuth: false }]);
      const appChanged = await call('PUT', input);
      givenApp();
      givenBranches([{ branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH }]);
      const branchChanged = await call('PUT', input);

      // Assert
      for (const { status, body } of [appChanged, branchChanged]) {
        expect(status).toBe(409);
        expect(body?.error?.code).toBe('ChangedSinceOpened');
      }
      expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
      expect(updateBranchInputs()).toEqual([]);
    });

    it('should keep the app password and undo the branches when one is refused', async () => {
      // Arrange
      givenApp({ enableBasicAuth: true, basicAuthCredentials: HASH });
      givenBranches([
        { branchName: 'main', enableBasicAuth: false, basicAuthCredentials: HASH },
        { branchName: 'dev', enableBasicAuth: false },
      ]);
      amplifyMock
        .on(UpdateBranchCommand, { branchName: 'dev' })
        .rejects(new Error('Too many requests'));

      // Act
      const { status } = await call('PUT', {
        allBranches: false,
        branches: [
          { branchName: 'main', restricted: true },
          { branchName: 'dev', restricted: true, username: 'alice', password: 'pw' },
        ],
      });

      // Assert
      expect(status).toBe(500);
      expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
      expect(updateBranchInputs().at(-1)).toEqual({
        appId: APP_ID,
        branchName: 'main',
        enableBasicAuth: false,
      });
    });

    it('should refuse a branch that does not exist', async () => {
      givenApp();
      givenBranches([{ branchName: 'main' }]);

      const { status, body } = await call('PUT', {
        allBranches: false,
        branches: [{ branchName: 'nope', restricted: false }],
      });

      expect(status).toBe(400);
      expect(body?.error?.message).toBe('The branch nope does not exist.');
    });

    it('should refuse a username without a password', async () => {
      const { status, body } = await call('PUT', {
        allBranches: false,
        branches: [{ branchName: 'main', restricted: true, username: 'alice' }],
      });

      expect(status).toBe(400);
      expect(body?.error?.code).toBe('VALIDATION_ERROR');
    });

    it('should refuse a username with a colon', async () => {
      const { status } = await call('PUT', {
        allBranches: false,
        branches: [{ branchName: 'main', restricted: true, username: 'a:b', password: 'pw' }],
      });

      expect(status).toBe(400);
    });
  });

  describe('PUT /apps/:appId/access for all branches', () => {
    it('should set the app password and clear the branches own credentials', async () => {
      // Arrange
      givenApp();
      givenBranches([
        { branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH },
        { branchName: 'dev', enableBasicAuth: false, basicAuthCredentials: HASH },
        { branchName: 'qa', enableBasicAuth: false },
      ]);

      // Act
      const { status } = await call('PUT', {
        allBranches: true,
        setting: { restricted: true, username: 'team', password: 'secret' },
      });

      // Assert
      expect(status).toBe(200);
      expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
        appId: APP_ID,
        enableBasicAuth: true,
        basicAuthCredentials: Buffer.from('team:secret').toString('base64'),
      });
      expect(updateBranchInputs()).toEqual([
        { appId: APP_ID, branchName: 'main', enableBasicAuth: false, basicAuthCredentials: '' },
        { appId: APP_ID, branchName: 'dev', enableBasicAuth: false, basicAuthCredentials: '' },
      ]);
    });

    it('should make every branch public without touching stored credentials', async () => {
      // Arrange
      givenApp({ enableBasicAuth: true, basicAuthCredentials: HASH });
      givenBranches([{ branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH }]);

      // Act
      const { status } = await call('PUT', { allBranches: true, setting: { restricted: false } });

      // Assert
      expect(status).toBe(200);
      expect(amplifyMock.commandCalls(UpdateAppCommand)[0]?.args[0].input).toEqual({
        appId: APP_ID,
        enableBasicAuth: false,
      });
      expect(updateBranchInputs()).toEqual([
        { appId: APP_ID, branchName: 'main', enableBasicAuth: false },
      ]);
    });

    it('should refuse to make a branch public that was restricted since', async () => {
      // Arrange
      givenApp({ enableBasicAuth: true, basicAuthCredentials: HASH });
      givenBranches([{ branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH }]);

      // Act
      const { status } = await call('PUT', {
        allBranches: true,
        setting: { restricted: false },
        loaded: { ...loadedAccess({ main: false }), allBranches: true, appHasCredentials: true },
      });

      // Assert
      expect(status).toBe(409);
      expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
      expect(updateBranchInputs()).toEqual([]);
    });

    it('should say that the app password is set when a branch keeps its own', async () => {
      // Arrange
      givenApp();
      givenBranches([{ branchName: 'main', enableBasicAuth: true, basicAuthCredentials: HASH }]);
      amplifyMock.on(UpdateBranchCommand).rejects(
        Object.assign(new Error('Too many requests'), {
          name: 'LimitExceededException',
          $metadata: { httpStatusCode: 429 },
        }),
      );

      // Act
      const { body } = await call('PUT', {
        allBranches: true,
        setting: { restricted: true, username: 'team', password: 'secret' },
      });

      // Assert
      expect(body?.error?.message).toContain('some branches still ask for their own password');
      expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(1);
    });

    it('should refuse an app-wide restriction when no credentials exist', async () => {
      givenApp();
      givenBranches([]);

      const { status } = await call('PUT', { allBranches: true, setting: { restricted: true } });

      expect(status).toBe(400);
      expect(amplifyMock.commandCalls(UpdateAppCommand)).toHaveLength(0);
    });
  });
});
