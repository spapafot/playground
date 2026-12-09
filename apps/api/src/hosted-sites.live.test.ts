import https from 'node:https';
import {
  AmplifyClient,
  CreateAppCommand,
  CreateBranchCommand,
  CreateDeploymentCommand,
  DeleteAppCommand,
  GetJobCommand,
  StartDeploymentCommand,
  UpdateAppCommand,
  UpdateBranchCommand,
} from '@aws-sdk/client-amplify';
import { strToU8, zipSync } from 'fflate';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { loadConfig } from './config.js';
import { ClientFactory } from './emulator/client-factory.js';
import { EmulatorConnection } from './emulator/connection.js';
import { describeLive, liveApp, uniqueName } from './test/live-emulator.js';

const INDEX_HTML = '<!doctype html><title>lc-amp site</title>';
const SCRIPT = 'console.log("lc-amp");';
const JOB_POLL_MS = 250;
const JOB_POLL_ATTEMPTS = 40;
const FINISHED_STATUSES = new Set(['SUCCEED', 'FAILED', 'CANCELLED']);

const config = loadConfig();
const connection = new EmulatorConnection(config);
const amplify = new ClientFactory(config, connection).provider(
  'test-amplify',
  (baseConfig) => new AmplifyClient(baseConfig),
);

function putToEmulator(uploadUrl: string, body: Uint8Array): Promise<number> {
  return new Promise((resolve, reject) => {
    const request = https.request(
      uploadUrl,
      { method: 'PUT', agent: connection.getSession().httpsAgent },
      (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      },
    );
    request.on('error', reject);
    request.end(body);
  });
}

async function waitForJob(appId: string, branchName: string, jobId: string): Promise<string> {
  for (let attempt = 0; attempt < JOB_POLL_ATTEMPTS; attempt++) {
    const { job } = await amplify().send(new GetJobCommand({ appId, branchName, jobId }));
    const status = job?.summary?.status ?? '';
    if (FINISHED_STATUSES.has(status)) return status;
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_MS));
  }
  throw new Error(`Job ${jobId} did not finish.`);
}

describeLive('hosted sites against the emulator', () => {
  let appId = '';
  const branchName = 'main';
  let siteHost = '';

  beforeAll(async () => {
    const { app } = await amplify().send(new CreateAppCommand({ name: uniqueName('lc-amp-site') }));
    appId = app?.appId ?? '';
    await amplify().send(new CreateBranchCommand({ appId, branchName }));
    const deployment = await amplify().send(new CreateDeploymentCommand({ appId, branchName }));
    const archive = zipSync({
      'index.html': strToU8(INDEX_HTML),
      'assets/app.js': strToU8(SCRIPT),
    });
    expect(await putToEmulator(deployment.zipUploadUrl ?? '', archive)).toBe(200);
    await amplify().send(
      new StartDeploymentCommand({ appId, branchName, jobId: deployment.jobId }),
    );
    expect(await waitForJob(appId, branchName, deployment.jobId ?? '')).toBe('SUCCEED');
    siteHost = `${branchName}.${appId}.localhost:${config.apiPort}`;
  });

  afterAll(async () => {
    if (appId) await amplify().send(new DeleteAppCommand({ appId }));
  });

  it('should serve the deployed files on the site host', async () => {
    const page = await liveApp().request('/', { headers: { Host: siteHost } });
    const script = await liveApp().request('/assets/app.js', { headers: { Host: siteHost } });

    expect(page.status).toBe(200);
    expect(await page.text()).toBe(INDEX_HTML);
    expect(await script.text()).toBe(SCRIPT);
    expect(script.headers.get('x-content-type-options')).toBe('nosniff');
  });

  it('should answer the site, not the API, for /api on a site host', async () => {
    const response = await liveApp().request('/api/health', { headers: { Host: siteHost } });

    expect(response.status).toBe(404);
    expect(await response.text()).not.toContain('"endpoint"');
  });

  it('should pass on a redirect rule', async () => {
    await amplify().send(
      new UpdateAppCommand({
        appId,
        customRules: [{ source: '/old', target: '/assets/app.js', status: '301' }],
      }),
    );

    const response = await liveApp().request('/old', { headers: { Host: siteHost } });

    expect(response.status).toBe(301);
    expect(response.headers.get('location')).toBe('/assets/app.js');
  });

  it('should ask for and accept the branch password', async () => {
    // Arrange
    const credentials = Buffer.from('lc-amp:secret-1').toString('base64');
    await amplify().send(
      new UpdateBranchCommand({
        appId,
        branchName,
        enableBasicAuth: true,
        basicAuthCredentials: credentials,
      }),
    );

    // Act
    const challenged = await liveApp().request('/', { headers: { Host: siteHost } });
    const accepted = await liveApp().request('/', {
      headers: { Host: siteHost, Authorization: `Basic ${credentials}` },
    });

    // Assert
    expect(challenged.status).toBe(401);
    expect(challenged.headers.get('www-authenticate')).toContain('Basic');
    expect(accepted.status).toBe(200);
  });
});
