import { existsSync, type ReadStream } from 'node:fs';
import { Readable } from 'node:stream';
import { text } from 'node:stream/consumers';
import {
  AmplifyClient,
  BadRequestException,
  CreateDeploymentCommand,
  GetBranchCommand,
  GetJobCommand,
  ListArtifactsCommand,
  ListJobsCommand,
  NotFoundException,
  StartDeploymentCommand,
  StartJobCommand,
  StopJobCommand,
  UnauthorizedException,
} from '@aws-sdk/client-amplify';
import { GetBucketPolicyCommand, PutBucketPolicyCommand, S3Client } from '@aws-sdk/client-s3';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { spoolToTemporaryFile, UploadTooLargeError } from '../../shared/temporary-file.js';
import {
  callRoute,
  createTestApp,
  createTestContext,
  TEST_EMULATOR_ENDPOINT,
} from '../amplify-test-utils.js';
import { GET_OBJECT_STATEMENT_ID, LIST_BUCKET_STATEMENT_ID } from './deployment-source.js';
import type { ArtifactDto, JobDto, JobLogStepDto, JobSummaryDto } from './job-mappers.js';
import { createDeploymentsRoutes } from './routes.js';

vi.mock('../../shared/temporary-file.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/temporary-file.js')>();
  return { ...actual, spoolToTemporaryFile: vi.fn(actual.spoolToTemporaryFile) };
});

const APP_ID = 'd1a2b3c4';
const BRANCH = 'staging';
const BRANCH_PATH = `/apps/${APP_ID}/branches/${BRANCH}`;
const UPLOAD_PATH = `/apps/${APP_ID}/deployments/1/uploads/abc`;
const UPLOAD_URL = `${TEST_EMULATOR_ENDPOINT}${UPLOAD_PATH}?X-Amz-Expires=28800&X-Amz-Signature=sig`;
const LOG_PATH = `/apps/${APP_ID}/jobs/1/outputs/log1`;
const LOG_URL = `${TEST_EMULATOR_ENDPOINT}${LOG_PATH}?X-Amz-Signature=sig`;
const ARTIFACTS_URL = `${TEST_EMULATOR_ENDPOINT}/apps/${APP_ID}/jobs/1/outputs/art1?X-Amz-Signature=x`;
const ZIP_BYTES = Buffer.from('PK\u0003\u0004 the bytes of a zip');
const MAX_ZIP_BYTES = 64 * 1024 * 1024;
const BUCKET = 'lc-amp-site';
const STARTED = new Date('2026-12-09T10:00:00.000Z');
const ENDED = new Date('2026-12-09T10:00:01.000Z');

const amplifyMock = mockClient(AmplifyClient);
const s3Mock = mockClient(S3Client);

interface Body {
  job?: JobSummaryDto & Partial<JobDto>;
  jobs?: JobSummaryDto[];
  steps?: JobLogStepDto[];
  artifacts?: ArtifactDto[];
  error?: { code: string; message: string };
}

interface CapturedRequest {
  method: string;
  hostname: string;
  port?: number;
  path: string;
  query: Record<string, string>;
  headers: Record<string, string>;
  bodyText: string;
  filePath: string | null;
}

type HttpRequest = Parameters<NodeHttpHandler['handle']>[0];

/** A stand-in for the emulator's HTTPS handler that answers per request path. */
function createHttpStub(
  respond: (path: string) => { statusCode: number; body?: string } = () => ({ statusCode: 200 }),
) {
  const requests: CapturedRequest[] = [];
  const handle = vi.fn(async (request: HttpRequest) => {
    const fileStream = request.body instanceof Readable ? (request.body as ReadStream) : null;
    requests.push({
      method: request.method,
      hostname: request.hostname,
      port: request.port,
      path: request.path,
      query: request.query as Record<string, string>,
      headers: request.headers,
      bodyText: fileStream ? await text(fileStream) : '',
      filePath: fileStream ? String(fileStream.path) : null,
    });
    const answer = respond(request.path);
    return {
      response: {
        statusCode: answer.statusCode,
        headers: {},
        body: Readable.from([Buffer.from(answer.body ?? '')]),
      },
    };
  });
  return { handle, requests, http: { handle } as unknown as NodeHttpHandler };
}

function createApp(http = createHttpStub().http) {
  return createTestApp(createDeploymentsRoutes, createTestContext({ emulatorHttp: () => http }));
}

async function postZip(
  app: ReturnType<typeof createApp>,
  options: { contentType?: string; body?: Buffer; path?: string; headers?: Record<string, string> },
): Promise<{ status: number; body: Body }> {
  const response = await app.request(options.path ?? `${BRANCH_PATH}/deployments`, {
    method: 'POST',
    headers: {
      ...(options.contentType ? { 'Content-Type': options.contentType } : {}),
      ...options.headers,
    },
    body: options.body ?? ZIP_BYTES,
  });
  return { status: response.status, body: (await response.json()) as Body };
}

function notImplemented(operation: string): Error {
  return Object.assign(new Error(`operation ${operation} is not implemented`), {
    name: 'NotImplemented',
    $metadata: { httpStatusCode: 501 },
  });
}

function noSuchBucketPolicy(): Error {
  return Object.assign(new Error('The bucket policy does not exist'), {
    name: 'NoSuchBucketPolicy',
    $metadata: { httpStatusCode: 404 },
  });
}

function writtenPolicy(): { Statement: { Sid?: string }[] } {
  const policy = s3Mock.commandCalls(PutBucketPolicyCommand)[0]?.args[0].input.Policy ?? '{}';
  return JSON.parse(policy) as { Statement: { Sid?: string }[] };
}

function mockCreatedDeployment(uploadUrl = UPLOAD_URL): void {
  amplifyMock.on(GetBranchCommand).resolves({ branch: { branchName: BRANCH } as never });
  amplifyMock.on(CreateDeploymentCommand).resolves({ jobId: '1', zipUploadUrl: uploadUrl });
  amplifyMock
    .on(StopJobCommand)
    .resolves({ jobSummary: { jobId: '1', status: 'CANCELLED' } as never });
}

beforeEach(() => {
  amplifyMock.reset();
  s3Mock.reset();
  vi.mocked(spoolToTemporaryFile).mockClear();
});

describe('POST /apps/:appId/branches/:branch/deployments', () => {
  it('should upload the zip to the emulator and start the deployment', async () => {
    // Arrange
    mockCreatedDeployment();
    amplifyMock
      .on(StartDeploymentCommand)
      .resolves({ jobSummary: { jobId: '1', status: 'PENDING' } as never });
    const { requests, http } = createHttpStub();

    // Act
    const { status, body } = await postZip(createApp(http), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(201);
    expect(body.job).toMatchObject({ jobId: '1', status: 'PENDING' });
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({
      method: 'PUT',
      hostname: '127.0.0.1',
      port: 9297,
      path: UPLOAD_PATH,
      query: { 'X-Amz-Expires': '28800', 'X-Amz-Signature': 'sig' },
      headers: { host: '127.0.0.1:9297', 'content-length': String(ZIP_BYTES.length) },
      bodyText: ZIP_BYTES.toString(),
    });
    expect(amplifyMock.commandCalls(StartDeploymentCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: BRANCH,
      jobId: '1',
    });
    expect(amplifyMock.commandCalls(StopJobCommand)).toHaveLength(0);
  });

  it('should remove the spooled zip after the deployment', async () => {
    // Arrange
    mockCreatedDeployment();
    amplifyMock.on(StartDeploymentCommand).resolves({ jobSummary: { jobId: '1' } as never });
    const { requests, http } = createHttpStub();

    // Act
    await postZip(createApp(http), { contentType: 'application/x-zip-compressed' });

    // Assert
    const filePath = requests[0]?.filePath ?? '';
    expect(filePath).toMatch(/deployment\.zip$/);
    expect(existsSync(filePath)).toBe(false);
  });

  it('should answer 415 when the body is not sent as a zip', async () => {
    // Act
    const { status, body } = await postZip(createApp(), { contentType: 'text/plain' });

    // Assert
    expect(status).toBe(415);
    expect(body.error?.code).toBe('UNSUPPORTED_MEDIA_TYPE');
    expect(amplifyMock.calls()).toHaveLength(0);
  });

  it('should answer 413 when the declared length is over 64 MiB', async () => {
    // Act
    const { status, body } = await postZip(createApp(), {
      contentType: 'application/octet-stream',
      headers: { 'Content-Length': String(MAX_ZIP_BYTES + 1) },
    });

    // Assert
    expect(status).toBe(413);
    expect(body.error?.code).toBe('PAYLOAD_TOO_LARGE');
    expect(spoolToTemporaryFile).not.toHaveBeenCalled();
  });

  it('should answer 413 with a clear message when the streamed zip passes 64 MiB', async () => {
    // Arrange
    amplifyMock.on(GetBranchCommand).resolves({ branch: { branchName: BRANCH } as never });
    vi.mocked(spoolToTemporaryFile).mockRejectedValueOnce(new UploadTooLargeError(MAX_ZIP_BYTES));

    // Act
    const { status, body } = await postZip(createApp(), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(413);
    expect(body.error).toEqual({
      code: 'PAYLOAD_TOO_LARGE',
      message: expect.stringContaining('larger than 64 MiB'),
    });
    expect(vi.mocked(spoolToTemporaryFile).mock.calls[0]?.[1]).toMatchObject({
      maxBytes: MAX_ZIP_BYTES,
    });
    expect(amplifyMock.commandCalls(CreateDeploymentCommand)).toHaveLength(0);
  });

  it('should answer 400 when the zip is empty', async () => {
    // Arrange
    amplifyMock.on(GetBranchCommand).resolves({ branch: { branchName: BRANCH } as never });

    // Act
    const { status, body } = await postZip(createApp(), {
      contentType: 'application/zip',
      body: Buffer.alloc(0),
    });

    // Assert
    expect(status).toBe(400);
    expect(body.error?.code).toBe('VALIDATION_ERROR');
    expect(amplifyMock.commandCalls(CreateDeploymentCommand)).toHaveLength(0);
  });

  it('should answer 404 before reading the zip when the branch does not exist', async () => {
    // Arrange
    amplifyMock.on(GetBranchCommand).rejects(
      new NotFoundException({
        message: 'Branch nope not found.',
        $metadata: { httpStatusCode: 404 },
      }),
    );

    // Act
    const { status } = await postZip(createApp(), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(404);
    expect(spoolToTemporaryFile).not.toHaveBeenCalled();
    expect(amplifyMock.commandCalls(CreateDeploymentCommand)).toHaveLength(0);
  });

  it('should decode a branch name that holds a slash', async () => {
    // Arrange
    mockCreatedDeployment();
    amplifyMock.on(StartDeploymentCommand).resolves({ jobSummary: { jobId: '1' } as never });

    // Act
    const { status } = await postZip(createApp(), {
      contentType: 'application/zip',
      path: `/apps/${APP_ID}/branches/feature%2Flogin/deployments`,
    });

    // Assert
    expect(status).toBe(201);
    expect(amplifyMock.commandCalls(CreateDeploymentCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: 'feature/login',
    });
  });

  it('should refuse an upload URL that is not on the emulator host and stop the job', async () => {
    // Arrange
    mockCreatedDeployment('https://uploads.example.com/apps/x/deployments/1?sig=1');
    const { handle, http } = createHttpStub();

    // Act
    const { status, body } = await postZip(createApp(http), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(500);
    expect(body.error?.message).toContain('not on the emulator host: uploads.example.com');
    expect(handle).not.toHaveBeenCalled();
    expect(amplifyMock.commandCalls(StopJobCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: BRANCH,
      jobId: '1',
    });
    expect(amplifyMock.commandCalls(StartDeploymentCommand)).toHaveLength(0);
  });

  it('should stop the job when the upload fails', async () => {
    // Arrange
    mockCreatedDeployment();
    const { http } = createHttpStub(() => ({ statusCode: 403, body: 'Signature expired' }));

    // Act
    const { status, body } = await postZip(createApp(http), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(500);
    expect(body.error?.message).toBe('The zip upload answered HTTP 403: Signature expired');
    expect(amplifyMock.commandCalls(StopJobCommand)).toHaveLength(1);
    expect(amplifyMock.commandCalls(StartDeploymentCommand)).toHaveLength(0);
  });

  it('should stop the job and answer the start error when the start fails', async () => {
    // Arrange
    mockCreatedDeployment();
    amplifyMock.on(StartDeploymentCommand).rejects(
      new BadRequestException({
        message: 'Deployment file has not been uploaded.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const { status, body } = await postZip(createApp(), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(400);
    expect(body.error?.message).toBe('Deployment file has not been uploaded.');
    expect(amplifyMock.commandCalls(StopJobCommand)[0]?.args[0].input.jobId).toBe('1');
  });

  it('should answer the start error when stopping the job fails too', async () => {
    // Arrange
    mockCreatedDeployment();
    amplifyMock
      .on(StartDeploymentCommand)
      .rejects(
        new BadRequestException({ message: 'Start failed.', $metadata: { httpStatusCode: 400 } }),
      );
    amplifyMock.on(StopJobCommand).rejects(new Error('Stop failed.'));

    // Act
    const { status, body } = await postZip(createApp(), { contentType: 'application/zip' });

    // Assert
    expect(status).toBe(400);
    expect(body.error?.message).toBe('Start failed.');
  });
});

describe('POST /apps/:appId/branches/:branch/deployments/source', () => {
  function deploySource(body: unknown) {
    return callRoute<Body>(createApp(), `${BRANCH_PATH}/deployments/source`, 'POST', body);
  }

  beforeEach(() => {
    amplifyMock.on(StartDeploymentCommand).resolves({
      jobSummary: { jobId: '2', status: 'PENDING', sourceUrl: 's3://x/', sourceUrlType: 'ZIP' },
    } as never);
  });

  it('should let Amplify read a bucket without a policy, then start the deployment', async () => {
    // Arrange
    s3Mock.on(GetBucketPolicyCommand).rejects(noSuchBucketPolicy());

    // Act
    const { status, body } = await deploySource({
      sourceUrl: `s3://${BUCKET}/builds/site.zip`,
      sourceUrlType: 'ZIP',
    });

    // Assert
    expect(status).toBe(201);
    expect(body?.job?.jobId).toBe('2');
    expect(writtenPolicy()).toEqual({
      Version: '2012-10-17',
      Statement: [
        {
          Sid: GET_OBJECT_STATEMENT_ID,
          Effect: 'Allow',
          Principal: { Service: 'amplify.amazonaws.com' },
          Action: 's3:GetObject',
          Resource: `arn:aws:s3:::${BUCKET}/*`,
        },
        {
          Sid: LIST_BUCKET_STATEMENT_ID,
          Effect: 'Allow',
          Principal: { Service: 'amplify.amazonaws.com' },
          Action: 's3:ListBucket',
          Resource: `arn:aws:s3:::${BUCKET}`,
        },
      ],
    });
    expect(amplifyMock.commandCalls(StartDeploymentCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: BRANCH,
      sourceUrl: `s3://${BUCKET}/builds/site.zip`,
      sourceUrlType: 'ZIP',
    });
  });

  it('should keep the other statements of an existing bucket policy', async () => {
    // Arrange
    const otherStatement = {
      Sid: 'TeamRead',
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::000000000000:root' },
      Action: 's3:GetObject',
      Resource: `arn:aws:s3:::${BUCKET}/*`,
    };
    s3Mock.on(GetBucketPolicyCommand).resolves({
      Policy: JSON.stringify({ Version: '2012-10-17', Statement: [otherStatement] }),
    });

    // Act
    await deploySource({ sourceUrl: `s3://${BUCKET}/web/`, sourceUrlType: 'BUCKET_PREFIX' });

    // Assert
    expect(writtenPolicy().Statement.map((statement) => statement.Sid)).toEqual([
      'TeamRead',
      GET_OBJECT_STATEMENT_ID,
      LIST_BUCKET_STATEMENT_ID,
    ]);
    expect(writtenPolicy().Statement[0]).toEqual(otherStatement);
  });

  it('should not write the bucket policy when Amplify can already read the bucket', async () => {
    // Arrange
    s3Mock.on(GetBucketPolicyCommand).rejects(noSuchBucketPolicy());
    await deploySource({ sourceUrl: `s3://${BUCKET}/site.zip`, sourceUrlType: 'ZIP' });
    const firstPolicy = s3Mock.commandCalls(PutBucketPolicyCommand)[0]?.args[0].input.Policy;
    s3Mock.reset();
    s3Mock.on(GetBucketPolicyCommand).resolves({ Policy: firstPolicy });

    // Act
    const { status } = await deploySource({
      sourceUrl: `s3://${BUCKET}/site.zip`,
      sourceUrlType: 'ZIP',
    });

    // Assert
    expect(status).toBe(201);
    expect(s3Mock.commandCalls(PutBucketPolicyCommand)).toHaveLength(0);
  });

  it('should end a BUCKET_PREFIX source with a slash', async () => {
    // Arrange
    s3Mock.on(GetBucketPolicyCommand).rejects(noSuchBucketPolicy());

    // Act
    await deploySource({ sourceUrl: `s3://${BUCKET}/web`, sourceUrlType: 'BUCKET_PREFIX' });
    await deploySource({ sourceUrl: `s3://${BUCKET}`, sourceUrlType: 'BUCKET_PREFIX' });

    // Assert
    const sourceUrls = amplifyMock
      .commandCalls(StartDeploymentCommand)
      .map((call) => call.args[0].input.sourceUrl);
    expect(sourceUrls).toEqual([`s3://${BUCKET}/web/`, `s3://${BUCKET}/`]);
  });

  it('should start an https source without touching S3', async () => {
    // Act
    const { status } = await deploySource({
      sourceUrl: 'https://example.com/site.zip',
      sourceUrlType: 'ZIP',
    });

    // Assert
    expect(status).toBe(201);
    expect(s3Mock.calls()).toHaveLength(0);
    expect(amplifyMock.commandCalls(StartDeploymentCommand)[0]?.args[0].input.sourceUrl).toBe(
      'https://example.com/site.zip',
    );
  });

  it.each([
    ['a BUCKET_PREFIX source outside S3', 'https://example.com/site/', 'BUCKET_PREFIX'],
    ['a ZIP source that names a prefix', `s3://${BUCKET}/web/`, 'ZIP'],
    ['a ZIP source that names a bucket', `s3://${BUCKET}`, 'ZIP'],
    ['an S3 location with an invalid bucket', 's3://Not_A_Bucket/site.zip', 'ZIP'],
    ['a URL that is neither S3 nor http(s)', 'ftp://example.com/site.zip', 'ZIP'],
    ['an unknown source type', `s3://${BUCKET}/site.zip`, 'MANIFEST'],
  ])('should answer 400 for %s', async (_case, sourceUrl, sourceUrlType) => {
    // Act
    const { status, body } = await deploySource({ sourceUrl, sourceUrlType });

    // Assert
    expect(status).toBe(400);
    expect(body?.error?.code).toBe('VALIDATION_ERROR');
    expect(amplifyMock.calls()).toHaveLength(0);
  });

  it('should answer 403 when the bucket policy still keeps Amplify out', async () => {
    // Arrange
    s3Mock.on(GetBucketPolicyCommand).rejects(noSuchBucketPolicy());
    amplifyMock.on(StartDeploymentCommand).rejects(
      new UnauthorizedException({
        message: 'The bucket policy is either missing or has insufficient permissions',
        $metadata: { httpStatusCode: 401 },
      }),
    );

    // Act
    const { status } = await deploySource({
      sourceUrl: `s3://${BUCKET}/site.zip`,
      sourceUrlType: 'ZIP',
    });

    // Assert
    expect(status).toBe(403);
  });
});

describe('jobs routes', () => {
  it('should list every page of jobs, newest first', async () => {
    // Arrange
    amplifyMock
      .on(ListJobsCommand)
      .resolvesOnce({
        jobSummaries: [
          { jobId: '9', status: 'SUCCEED', startTime: STARTED },
          { jobId: '10', status: 'RUNNING', startTime: STARTED },
        ] as never,
        nextToken: 'next',
      })
      .resolvesOnce({ jobSummaries: [{ jobId: '8', status: 'FAILED' }] as never });

    // Act
    const { status, body } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs`);

    // Assert
    expect(status).toBe(200);
    expect(body?.jobs?.map((job) => job.jobId)).toEqual(['10', '9', '8']);
    expect(amplifyMock.commandCalls(ListJobsCommand)[1]?.args[0].input.nextToken).toBe('next');
  });

  it('should return a job with its steps and no pre-signed URL', async () => {
    // Arrange
    amplifyMock.on(GetJobCommand).resolves({
      job: {
        summary: {
          jobArn: 'arn:aws:amplify:us-east-1:000000000000:apps/d1a2b3c4/branches/staging/jobs/1',
          jobId: '1',
          status: 'FAILED',
          jobType: 'RELEASE',
          commitId: '',
          commitMessage: '',
          commitTime: STARTED,
          startTime: STARTED,
          endTime: ENDED,
        },
        steps: [
          {
            stepName: 'DEPLOY',
            status: 'SUCCEED',
            startTime: STARTED,
            endTime: ENDED,
            logUrl: LOG_URL,
            artifactsUrl: ARTIFACTS_URL,
            screenshots: { iphone7plus: ARTIFACTS_URL },
          },
          {
            stepName: 'BUILD',
            status: 'FAILED',
            startTime: STARTED,
            endTime: ENDED,
            statusReason: 'This emulator has no build environment.',
          },
        ],
      },
    } as never);

    // Act
    const { status, body } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs/1`);

    // Assert
    expect(status).toBe(200);
    expect(body?.job).toEqual({
      jobId: '1',
      jobArn: 'arn:aws:amplify:us-east-1:000000000000:apps/d1a2b3c4/branches/staging/jobs/1',
      jobType: 'RELEASE',
      status: 'FAILED',
      startTime: STARTED.toISOString(),
      endTime: ENDED.toISOString(),
      commitId: null,
      commitMessage: null,
      commitTime: STARTED.toISOString(),
      sourceUrl: null,
      sourceUrlType: null,
      steps: [
        {
          stepName: 'DEPLOY',
          status: 'SUCCEED',
          startTime: STARTED.toISOString(),
          endTime: ENDED.toISOString(),
          statusReason: null,
          hasLog: true,
          hasArtifacts: true,
        },
        {
          stepName: 'BUILD',
          status: 'FAILED',
          startTime: STARTED.toISOString(),
          endTime: ENDED.toISOString(),
          statusReason: 'This emulator has no build environment.',
          hasLog: false,
          hasArtifacts: false,
        },
      ],
    });
    expect(JSON.stringify(body)).not.toContain('X-Amz-Signature');
  });

  it('should answer 404 for a job that does not exist', async () => {
    // Arrange
    amplifyMock
      .on(GetJobCommand)
      .rejects(
        new NotFoundException({ message: 'Job 99 not found.', $metadata: { httpStatusCode: 404 } }),
      );

    // Act
    const { status } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs/99`);

    // Assert
    expect(status).toBe(404);
  });

  it.each([
    ['a job ID that is not a number', `${BRANCH_PATH}/jobs/latest`],
    ['an app ID that is not an Amplify one', `/apps/APP-1/branches/${BRANCH}/jobs`],
  ])('should answer 400 for %s', async (_case, path) => {
    // Act
    const { status, body } = await callRoute<Body>(createApp(), path);

    // Assert
    expect(status).toBe(400);
    expect(body?.error?.code).toBe('VALIDATION_ERROR');
    expect(amplifyMock.calls()).toHaveLength(0);
  });

  it('should read each step log from the emulator and split it into lines', async () => {
    // Arrange
    amplifyMock.on(GetJobCommand).resolves({
      job: {
        summary: { jobId: '1', status: 'SUCCEED' },
        steps: [
          { stepName: 'DEPLOY', status: 'SUCCEED', logUrl: LOG_URL },
          { stepName: 'VERIFY', status: 'SUCCEED' },
        ],
      },
    } as never);
    const { requests, http } = createHttpStub(() => ({
      statusCode: 200,
      body: 'DEPLOY job 1\r\npublishing 1 file(s)\nDEPLOY SUCCEED\n',
    }));

    // Act
    const { status, body } = await callRoute<Body>(createApp(http), `${BRANCH_PATH}/jobs/1/log`);

    // Assert
    expect(status).toBe(200);
    expect(body?.steps).toEqual([
      {
        stepName: 'DEPLOY',
        status: 'SUCCEED',
        lines: ['DEPLOY job 1', 'publishing 1 file(s)', 'DEPLOY SUCCEED'],
      },
      { stepName: 'VERIFY', status: 'SUCCEED', lines: [] },
    ]);
    expect(requests).toEqual([
      expect.objectContaining({
        method: 'GET',
        path: LOG_PATH,
        query: { 'X-Amz-Signature': 'sig' },
      }),
    ]);
  });

  it('should refuse a log URL that is not on the emulator host', async () => {
    // Arrange
    amplifyMock.on(GetJobCommand).resolves({
      job: {
        summary: { jobId: '1', status: 'SUCCEED' },
        steps: [{ stepName: 'DEPLOY', status: 'SUCCEED', logUrl: 'https://logs.example.com/1' }],
      },
    } as never);
    const { handle, http } = createHttpStub();

    // Act
    const { status, body } = await callRoute<Body>(createApp(http), `${BRANCH_PATH}/jobs/1/log`);

    // Assert
    expect(status).toBe(500);
    expect(body?.error?.message).toContain('not on the emulator host: logs.example.com');
    expect(handle).not.toHaveBeenCalled();
  });

  it('should start a release job for a Git branch', async () => {
    // Arrange
    amplifyMock.on(StartJobCommand).resolves({
      jobSummary: { jobId: '3', status: 'PENDING', jobType: 'RELEASE', startTime: STARTED },
    } as never);

    // Act
    const { status, body } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs`, 'POST', {
      jobType: 'RELEASE',
    });

    // Assert
    expect(status).toBe(201);
    expect(body?.job).toMatchObject({ jobId: '3', jobType: 'RELEASE', status: 'PENDING' });
    expect(amplifyMock.commandCalls(StartJobCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: BRANCH,
      jobType: 'RELEASE',
    });
  });

  it('should answer 400 for a job type other than RELEASE', async () => {
    // Act
    const { status } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs`, 'POST', {
      jobType: 'RETRY',
    });

    // Assert
    expect(status).toBe(400);
    expect(amplifyMock.calls()).toHaveLength(0);
  });

  it('should stop a job', async () => {
    // Arrange
    amplifyMock
      .on(StopJobCommand)
      .resolves({ jobSummary: { jobId: '2', status: 'CANCELLING' } as never });

    // Act
    const { status, body } = await callRoute<Body>(
      createApp(),
      `${BRANCH_PATH}/jobs/2/stop`,
      'POST',
    );

    // Assert
    expect(status).toBe(200);
    expect(body?.job).toMatchObject({ jobId: '2', status: 'CANCELLING' });
    expect(amplifyMock.commandCalls(StopJobCommand)[0]?.args[0].input).toEqual({
      appId: APP_ID,
      branchName: BRANCH,
      jobId: '2',
    });
  });

  it('should list the artifacts of a job', async () => {
    // Arrange
    amplifyMock
      .on(ListArtifactsCommand)
      .resolves({ artifacts: [{ artifactId: 'a1', artifactFileName: 'build.zip' }] });

    // Act
    const { status, body } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs/1/artifacts`);

    // Assert
    expect(status).toBe(200);
    expect(body?.artifacts).toEqual([{ artifactId: 'a1', fileName: 'build.zip' }]);
  });

  it('should answer unsupported when the emulator does not implement ListArtifacts', async () => {
    // Arrange
    amplifyMock.on(ListArtifactsCommand).rejects(notImplemented('ListArtifacts'));

    // Act
    const { status, body } = await callRoute<Body>(createApp(), `${BRANCH_PATH}/jobs/1/artifacts`);

    // Assert
    expect(status).toBe(501);
    expect(body?.error?.code).toBe('UNSUPPORTED');
  });
});
