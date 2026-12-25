import { Readable } from 'node:stream';
import {
  CognitoIdentityProviderClient,
  CreateUserImportJobCommand,
  ListUserImportJobsCommand,
  StartUserImportJobCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import { CreateRoleCommand, IAMClient, PutRolePolicyCommand } from '@aws-sdk/client-iam';
import type { NodeHttpHandler } from '@smithy/node-http-handler';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createImportJob,
  createImportRole,
  IMPORT_ROLE_PERMISSIONS_POLICY,
  IMPORT_ROLE_TRUST_POLICY,
  listImportJobs,
  startImportJob,
  uploadImportCsv,
} from './import-jobs-service.js';

const POOL_ID = 'us-east-1_abc123';
const JOB_ID = 'import-T9KAARNV4h';
const EMULATOR_ENDPOINT = 'https://127.0.0.1:9297';
const UPLOAD_URL = `${EMULATOR_ENDPOINT}/user-import-jobs/${POOL_ID}/${JOB_ID}`;
const ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/importer';
const CSV = 'cognito:username,email\nana,ana@example.com\n';
const CREATED = new Date('2026-11-20T10:00:00.000Z');

const credentials = { accessKeyId: 'key', secretAccessKey: 'secret' };
const cognitoMock = mockClient(CognitoIdentityProviderClient);
const iamMock = mockClient(IAMClient);
const cognito = new CognitoIdentityProviderClient({ region: 'us-east-1', credentials });
const iam = new IAMClient({ region: 'us-east-1', credentials });

function createHttpStub(statusCode = 200, body = '') {
  const handle = vi.fn().mockResolvedValue({
    response: { statusCode, headers: {}, body: Readable.from([Buffer.from(body)]) },
  });
  return { handle, http: { handle } as unknown as NodeHttpHandler };
}

beforeEach(() => {
  cognitoMock.reset();
  iamMock.reset();
});

describe('uploadImportCsv', () => {
  it('should PUT the CSV to the pre-signed URL', async () => {
    // Arrange
    const { handle, http } = createHttpStub();

    // Act
    await uploadImportCsv(http, EMULATOR_ENDPOINT, `${UPLOAD_URL}?X-Amz-Signature=abc`, CSV);

    // Assert
    const [request] = handle.mock.calls[0] ?? [];
    expect(request).toMatchObject({
      method: 'PUT',
      protocol: 'https:',
      hostname: '127.0.0.1',
      port: 9297,
      path: `/user-import-jobs/${POOL_ID}/${JOB_ID}`,
      query: { 'X-Amz-Signature': 'abc' },
      headers: {
        'content-type': 'text/csv',
        'content-length': String(Buffer.byteLength(CSV)),
      },
    });
    expect(String(request.body)).toBe(CSV);
  });

  it('should refuse a URL that is not on the emulator host', async () => {
    const { handle, http } = createHttpStub();

    await expect(
      uploadImportCsv(http, EMULATOR_ENDPOINT, 'https://example.com/upload', CSV),
    ).rejects.toThrow('not on the emulator host');
    expect(handle).not.toHaveBeenCalled();
  });

  it('should report a failed upload with its status and body', async () => {
    const { http } = createHttpStub(403, 'Signature expired');

    await expect(uploadImportCsv(http, EMULATOR_ENDPOINT, UPLOAD_URL, CSV)).rejects.toThrow(
      'The CSV upload answered HTTP 403: Signature expired',
    );
  });
});

describe('createImportJob', () => {
  it('should create the job, upload its CSV and answer the job without the URL', async () => {
    // Arrange
    cognitoMock.on(CreateUserImportJobCommand).resolves({
      UserImportJob: {
        JobId: JOB_ID,
        JobName: 'lc-import',
        PreSignedUrl: UPLOAD_URL,
        Status: 'Created',
        CloudWatchLogsRoleArn: ROLE_ARN,
        CreationDate: CREATED,
        ImportedUsers: 0,
        SkippedUsers: 0,
        FailedUsers: 0,
      },
    });
    const { handle, http } = createHttpStub();

    // Act
    const job = await createImportJob(
      { cognito, http, emulatorEndpoint: EMULATOR_ENDPOINT },
      POOL_ID,
      {
        jobName: 'lc-import',
        cloudWatchLogsRoleArn: ROLE_ARN,
        csv: CSV,
        passwordHashingAlgorithm: 'BCRYPT',
      },
    );

    // Assert
    expect(cognitoMock.commandCalls(CreateUserImportJobCommand)[0]?.args[0].input).toMatchObject({
      PasswordHashingAlgorithm: 'BCRYPT',
    });
    expect(job).toEqual({
      jobId: JOB_ID,
      jobName: 'lc-import',
      status: 'Created',
      cloudWatchLogsRoleArn: ROLE_ARN,
      creationDate: CREATED.toISOString(),
      startDate: null,
      completionDate: null,
      completionMessage: null,
      importedUsers: 0,
      skippedUsers: 0,
      failedUsers: 0,
      passwordHashingAlgorithm: null,
    });
    expect(handle).toHaveBeenCalledTimes(1);
  });
});

describe('listImportJobs', () => {
  it('should follow the pagination token', async () => {
    cognitoMock
      .on(ListUserImportJobsCommand)
      .resolvesOnce({ UserImportJobs: [{ JobId: 'import-a' }], PaginationToken: 'next' })
      .resolvesOnce({ UserImportJobs: [{ JobId: 'import-b' }] });

    const jobs = await listImportJobs(cognito, POOL_ID);

    expect(jobs.map((job) => job.jobId)).toEqual(['import-a', 'import-b']);
    expect(
      cognitoMock.commandCalls(ListUserImportJobsCommand)[1]?.args[0].input.PaginationToken,
    ).toBe('next');
  });
});

describe('startImportJob', () => {
  it('should answer the started job', async () => {
    cognitoMock
      .on(StartUserImportJobCommand)
      .resolves({ UserImportJob: { JobId: JOB_ID, Status: 'Pending', ImportedUsers: 2 } });

    const job = await startImportJob(cognito, POOL_ID, JOB_ID);

    expect(job).toMatchObject({ status: 'Pending', importedUsers: 2 });
  });
});

describe('createImportRole', () => {
  it('should create a role Cognito can assume with the CloudWatch Logs permissions', async () => {
    iamMock.on(CreateRoleCommand).resolves({
      Role: {
        RoleName: 'importer',
        Arn: ROLE_ARN,
        Path: '/service-role/',
        RoleId: 'AROA',
        CreateDate: CREATED,
      },
    });
    iamMock.on(PutRolePolicyCommand).resolves({});

    const role = await createImportRole(iam, 'importer');

    expect(role).toEqual({ roleName: 'importer', arn: ROLE_ARN });
    const createInput = iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input;
    expect(JSON.parse(createInput?.AssumeRolePolicyDocument ?? '')).toEqual(
      IMPORT_ROLE_TRUST_POLICY,
    );
    const policyInput = iamMock.commandCalls(PutRolePolicyCommand)[0]?.args[0].input;
    expect(JSON.parse(policyInput?.PolicyDocument ?? '')).toEqual(IMPORT_ROLE_PERMISSIONS_POLICY);
  });
});
