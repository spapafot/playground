import { PutBucketPolicyCommand } from '@aws-sdk/client-s3';
import { strToU8, zipSync } from 'fflate';
import { afterAll, expect, it } from 'vitest';
import { loadConfig } from '../../config.js';
import { ClientFactory } from '../../emulator/client-factory.js';
import { EmulatorConnection } from '../../emulator/connection.js';
import { describeLive, liveApp, uniqueName } from '../../test/live-emulator.js';
import type { GitAppDto, ManualAppDto } from './create/create-service.js';
import {
  GET_OBJECT_STATEMENT_ID,
  LIST_BUCKET_STATEMENT_ID,
} from './deployments/deployment-source.js';
import type { JobDto, JobLogStepDto, JobSummaryDto } from './deployments/job-mappers.js';

const APP_PREFIX = 'lc-amp-apps';
const BUCKET_PREFIX = 'lc-amp-src';
const INDEX_HTML = '<!doctype html><title>lc-amp apps</title>';
const JOB_POLL_MS = 250;
const JOB_POLL_ATTEMPTS = 40;
const FINISHED_STATUSES = new Set(['SUCCEED', 'FAILED', 'CANCELLED']);
const KEPT_STATEMENT_ID = 'LcAmpKeep';

const app = liveApp();
const config = loadConfig();
const s3 = new ClientFactory(config, new EmulatorConnection(config)).s3;
const createdAppIds: string[] = [];
const createdBuckets: string[] = [];

function branchPath(appId: string, branchName: string, suffix = ''): string {
  return `/api/amplify/apps/${appId}/branches/${encodeURIComponent(branchName)}${suffix}`;
}

async function sendJson<Body>(
  path: string,
  method: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> {
  const response = await app.request(path, {
    method,
    headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as Body };
}

async function createManualApp(branchName: string): Promise<ManualAppDto> {
  const created = await sendJson<ManualAppDto>('/api/amplify/create/manual', 'POST', {
    appName: uniqueName(APP_PREFIX),
    branchName,
  });
  expect(created.status).toBe(201);
  createdAppIds.push(created.body.app.appId);
  return created.body;
}

async function createBucket(): Promise<string> {
  const bucket = uniqueName(BUCKET_PREFIX);
  const created = await sendJson('/api/s3/buckets', 'POST', { name: bucket });
  expect(created.status).toBe(201);
  createdBuckets.push(bucket);
  return bucket;
}

async function putObject(bucket: string, key: string, body: Uint8Array | string): Promise<void> {
  const response = await app.request(
    `/api/s3/buckets/${bucket}/object?key=${encodeURIComponent(key)}`,
    { method: 'PUT', body },
  );
  expect(response.status).toBe(201);
}

async function waitForJob(appId: string, branchName: string, jobId: string): Promise<JobDto> {
  for (let attempt = 0; attempt < JOB_POLL_ATTEMPTS; attempt++) {
    const { body } = await sendJson<{ job: JobDto }>(
      branchPath(appId, branchName, `/jobs/${jobId}`),
      'GET',
    );
    if (FINISHED_STATUSES.has(body.job.status)) return body.job;
    await new Promise((resolve) => setTimeout(resolve, JOB_POLL_MS));
  }
  throw new Error(`Job ${jobId} of ${branchName} did not finish.`);
}

afterAll(async () => {
  for (const appId of createdAppIds) {
    await app.request(`/api/amplify/apps/${appId}`, { method: 'DELETE' });
  }
  for (const bucket of createdBuckets) {
    await app.request(`/api/s3/buckets/${bucket}/empty`, { method: 'POST' });
    await app.request(`/api/s3/buckets/${bucket}`, { method: 'DELETE' });
  }
});

describeLive('Amplify apps and deployments against the emulator', () => {
  it('should create a manual app, deploy a zip and read the deployment log', async () => {
    // Arrange
    const { app: created, branch } = await createManualApp('staging');
    const archive = zipSync({
      'index.html': strToU8(INDEX_HTML),
      'about/index.html': strToU8('<p>About</p>'),
    });

    // Act
    const deployed = await app.request(
      branchPath(created.appId, branch.branchName, '/deployments'),
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/zip' },
        body: archive,
      },
    );
    const { job } = (await deployed.json()) as { job: JobSummaryDto };
    const finished = await waitForJob(created.appId, branch.branchName, job.jobId);
    const log = await sendJson<{ steps: JobLogStepDto[] }>(
      branchPath(created.appId, branch.branchName, `/jobs/${job.jobId}/log`),
      'GET',
    );
    const jobs = await sendJson<{ jobs: JobSummaryDto[] }>(
      branchPath(created.appId, branch.branchName, '/jobs'),
      'GET',
    );
    const artifacts = await sendJson<{ error: { code: string } }>(
      branchPath(created.appId, branch.branchName, `/jobs/${job.jobId}/artifacts`),
      'GET',
    );
    const rebuild = await sendJson(branchPath(created.appId, branch.branchName, '/jobs'), 'POST', {
      jobType: 'RELEASE',
    });

    // Assert
    expect(created.customRules).toEqual([
      { source: '/<*>', target: '/index.html', status: '404-200', condition: null },
    ]);
    expect(deployed.status).toBe(201);
    expect(finished.status).toBe('SUCCEED');
    expect(finished.steps.map((step) => step.stepName)).toEqual(['DEPLOY', 'VERIFY']);
    expect(JSON.stringify(finished)).not.toContain('X-Amz-Signature');
    const deployLog = log.body.steps.find((step) => step.stepName === 'DEPLOY');
    expect(deployLog?.lines).toContain('publishing 2 file(s)');
    expect(deployLog?.lines.at(-1)).toBe('DEPLOY SUCCEED');
    expect(jobs.body.jobs[0]).toMatchObject({ jobId: job.jobId, status: 'SUCCEED' });
    expect(artifacts.status).toBe(501);
    expect(artifacts.body.error.code).toBe('UNSUPPORTED');
    // The emulator builds only Git apps; a manual app takes deployments only
    expect(rebuild.status).toBe(400);
  });

  it('should create a Git app whose build fails for want of a build environment', async () => {
    // Arrange
    const branchName = 'feature/lc';

    // Act
    const created = await sendJson<GitAppDto>('/api/amplify/create/git', 'POST', {
      appName: uniqueName(APP_PREFIX),
      repository: 'https://github.com/example/lc-amp-site',
      branchName,
      monorepoRoot: 'apps/web',
    });
    const { app: gitApp, branch, job } = created.body;
    createdAppIds.push(gitApp.appId);
    const finished = await waitForJob(gitApp.appId, branchName, job.jobId);
    const log = await sendJson<{ steps: JobLogStepDto[] }>(
      branchPath(gitApp.appId, branchName, `/jobs/${job.jobId}/log`),
      'GET',
    );
    const rebuild = await sendJson<{ job: JobSummaryDto }>(
      branchPath(gitApp.appId, branchName, '/jobs'),
      'POST',
      { jobType: 'RELEASE' },
    );
    const stopped = await sendJson<{ job: JobSummaryDto }>(
      branchPath(gitApp.appId, branchName, `/jobs/${rebuild.body.job.jobId}/stop`),
      'POST',
    );

    // Assert
    expect(created.status).toBe(201);
    expect(gitApp).toMatchObject({
      repository: 'https://github.com/example/lc-amp-site',
      environmentVariables: { AMPLIFY_MONOREPO_APP_ROOT: 'apps/web' },
    });
    expect(branch).toMatchObject({ branchName, displayName: 'feature-lc' });
    expect(job).toMatchObject({ jobType: 'RELEASE', status: 'PENDING' });
    expect(finished.status).toBe('FAILED');
    expect(finished.steps).toEqual([
      expect.objectContaining({
        stepName: 'BUILD',
        status: 'FAILED',
        statusReason: expect.stringContaining('no build environment'),
        hasLog: false,
      }),
    ]);
    expect(log.body.steps).toEqual([{ stepName: 'BUILD', status: 'FAILED', lines: [] }]);
    expect(rebuild.status).toBe(201);
    expect(stopped.status).toBe(200);
    expect(['CANCELLING', 'CANCELLED']).toContain(stopped.body.job.status);
  });

  it('should deploy from S3 after letting Amplify read the bucket', async () => {
    // Arrange
    const bucket = await createBucket();
    const keptStatement = {
      Sid: KEPT_STATEMENT_ID,
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 's3:GetObject',
      Resource: `arn:aws:s3:::${bucket}/*`,
    };
    await s3().send(
      new PutBucketPolicyCommand({
        Bucket: bucket,
        Policy: JSON.stringify({ Version: '2012-10-17', Statement: [keptStatement] }),
      }),
    );
    await putObject(bucket, 'builds/site.zip', zipSync({ 'index.html': strToU8(INDEX_HTML) }));
    await putObject(bucket, 'web/index.html', INDEX_HTML);
    const { app: created, branch } = await createManualApp('main');

    // Act
    const zipDeploy = await sendJson<{ job: JobSummaryDto }>(
      branchPath(created.appId, branch.branchName, '/deployments/source'),
      'POST',
      { sourceUrl: `s3://${bucket}/builds/site.zip`, sourceUrlType: 'ZIP' },
    );
    const zipJob = await waitForJob(created.appId, branch.branchName, zipDeploy.body.job.jobId);
    const prefixDeploy = await sendJson<{ job: JobSummaryDto }>(
      branchPath(created.appId, branch.branchName, '/deployments/source'),
      'POST',
      { sourceUrl: `s3://${bucket}/web`, sourceUrlType: 'BUCKET_PREFIX' },
    );
    const prefixJob = await waitForJob(
      created.appId,
      branch.branchName,
      prefixDeploy.body.job.jobId,
    );
    const permissions = await sendJson<{ policy: { status: string; value: string } }>(
      `/api/s3/buckets/${bucket}/permissions`,
      'GET',
    );

    // Assert
    expect(zipDeploy.status).toBe(201);
    expect(zipJob).toMatchObject({ status: 'SUCCEED', sourceUrlType: 'ZIP' });
    expect(prefixDeploy.status).toBe(201);
    expect(prefixJob).toMatchObject({
      status: 'SUCCEED',
      sourceUrl: `s3://${bucket}/web/`,
      sourceUrlType: 'BUCKET_PREFIX',
    });
    const policy = JSON.parse(permissions.body.policy.value) as {
      Statement: { Sid: string }[];
    };
    expect(policy.Statement.map((statement) => statement.Sid)).toEqual([
      KEPT_STATEMENT_ID,
      GET_OBJECT_STATEMENT_ID,
      LIST_BUCKET_STATEMENT_ID,
    ]);
  });
});
