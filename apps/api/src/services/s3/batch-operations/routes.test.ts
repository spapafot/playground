import {
  CreateRoleCommand,
  DeleteRoleCommand,
  GetRoleCommand,
  IAMClient,
  ListRolePoliciesCommand,
  ListRolesCommand,
} from '@aws-sdk/client-iam';
import { HeadObjectCommand, S3Client } from '@aws-sdk/client-s3';
import {
  CreateJobCommand,
  DeleteJobTaggingCommand,
  DescribeJobCommand,
  GetJobTaggingCommand,
  ListJobsCommand,
  S3ControlClient,
  UpdateJobStatusCommand,
} from '@aws-sdk/client-s3-control';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  TEST_ACCOUNT_ID,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createBatchOperationsRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);
const s3Mock = mockClient(S3Client);
const iamMock = mockClient(IAMClient);
const ROLE_ARN = `arn:aws:iam::${TEST_ACCOUNT_ID}:role/batch`;
const JOB_ID = 'job-1';

function routes() {
  return withApiErrors(createBatchOperationsRoutes(createTestAreaContext()));
}

describe('S3 Batch Operations routes', () => {
  beforeEach(() => {
    controlMock.reset();
    s3Mock.reset();
    iamMock.reset();
    controlMock.on(GetJobTaggingCommand).resolves({ Tags: [] });
    controlMock.on(CreateJobCommand).resolves({ JobId: JOB_ID });
    controlMock.on(DescribeJobCommand).resolves({
      Job: { JobId: JOB_ID, Status: 'New', Operation: { S3DeleteObjectTagging: {} } },
    });
  });

  it('should list jobs with their progress', async () => {
    controlMock.on(ListJobsCommand).resolves({
      Jobs: [
        {
          JobId: JOB_ID,
          Operation: 'LambdaInvoke',
          Status: 'Active',
          Priority: 5,
          ProgressSummary: {
            TotalNumberOfTasks: 3,
            NumberOfTasksSucceeded: 1,
            NumberOfTasksFailed: 1,
          },
        },
      ],
    });

    const response = await callRoute(routes(), '/batch-jobs');

    expect(response).toEqual({
      status: 200,
      body: {
        jobs: [
          {
            id: JOB_ID,
            description: null,
            operation: 'LambdaInvoke',
            status: 'Active',
            priority: 5,
            creationTime: null,
            terminationDate: null,
            totalTasks: 3,
            succeededTasks: 1,
            failedTasks: 1,
          },
        ],
      },
    });
  });

  it('should describe a job that waits for its confirmation', async () => {
    controlMock.on(DescribeJobCommand).resolves({
      Job: {
        JobId: JOB_ID,
        Status: 'Suspended',
        SuspendedCause: 'AwaitingConfirmation',
        Operation: {
          S3PutObjectCopy: { TargetResource: 'arn:aws:s3:::target', TargetKeyPrefix: 'copied' },
        },
        ManifestGenerator: {
          S3JobManifestGenerator: {
            SourceBucket: 'arn:aws:s3:::source',
            EnableManifestOutput: false,
            Filter: { KeyNameConstraint: { MatchAnyPrefix: ['logs/'] } },
          },
        },
        Report: { Enabled: true, Bucket: 'arn:aws:s3:::reports', ReportScope: 'AllTasks' },
      },
    });

    const response = await callRoute(routes(), `/batch-jobs/${JOB_ID}`);

    expect(response.body).toMatchObject({
      job: {
        operation: 'S3PutObjectCopy',
        isAwaitingConfirmation: true,
        operationSettings: [
          ['Destination bucket', 'target'],
          ['Destination prefix', 'copied'],
          ['Storage class', ''],
        ],
        manifest: { source: 'generated', bucket: 'source', filters: ['Prefix: logs/'] },
        report: { isEnabled: true, bucket: 'reports', prefix: null, scope: 'AllTasks' },
      },
    });
  });

  it('should answer 404 for a job the emulator calls an invalid request', async () => {
    controlMock.on(DescribeJobCommand).rejects(awsError('InvalidRequest', 400, 'Job not found'));

    const response = await callRoute(routes(), '/batch-jobs/gone');

    expect(response.status).toBe(404);
  });

  it('should create a job that waits for its confirmation, with the manifest ETag', async () => {
    s3Mock.on(HeadObjectCommand).resolves({ ETag: '"abc"' });

    const response = await callRoute(routes(), '/batch-jobs', 'POST', {
      description: 'Tag the logs',
      priority: 10,
      roleArn: ROLE_ARN,
      operation: { type: 'replaceTags', tags: { team: 'a' } },
      manifest: { source: 'csv', bucket: 'source', key: 'manifest.csv', hasVersionIds: false },
      report: { bucket: 'reports', prefix: 'batch', scope: 'FailedTasksOnly' },
    });

    expect(response.status).toBe(201);
    expect(controlMock.commandCalls(CreateJobCommand)[0]?.args[0].input).toMatchObject({
      AccountId: TEST_ACCOUNT_ID,
      ConfirmationRequired: true,
      Operation: { S3PutObjectTagging: { TagSet: [{ Key: 'team', Value: 'a' }] } },
      Manifest: {
        Spec: { Format: 'S3BatchOperations_CSV_20180820', Fields: ['Bucket', 'Key'] },
        Location: { ObjectArn: 'arn:aws:s3:::source/manifest.csv', ETag: 'abc' },
      },
      Report: {
        Enabled: true,
        Bucket: 'arn:aws:s3:::reports',
        Prefix: 'batch',
        ReportScope: 'FailedTasksOnly',
      },
    });
  });

  it.each([
    { error: 'NotFound', status: 404 },
    { error: 'NoSuchBucket', status: 404 },
    { error: 'Forbidden', status: 403 },
  ])('should name a CSV manifest that S3 answers with $error', async ({ error, status }) => {
    // HeadObject answers have no body, so the SDK has only the status for a message
    s3Mock.on(HeadObjectCommand).rejects(awsError(error, status, 'UnknownError'));

    const response = await callRoute(routes(), '/batch-jobs', 'POST', {
      priority: 10,
      roleArn: ROLE_ARN,
      operation: { type: 'replaceTags', tags: { team: 'a' } },
      manifest: { source: 'csv', bucket: 'source', key: 'lists/nope.csv', hasVersionIds: false },
    });

    expect(response.status).toBe(status);
    expect(response.body).toMatchObject({
      error: {
        message: expect.stringContaining('s3://source/lists/nope.csv') as unknown,
      },
    });
    expect(controlMock.commandCalls(CreateJobCommand)).toHaveLength(0);
  });

  it('should not report a created job as refused when it can not be read afterwards', async () => {
    // Arrange: a 4xx would make the form delete the new role that the job uses
    controlMock.on(DescribeJobCommand).rejects(awsError('InvalidRequest', 400, 'Job not found'));

    // Act
    const response = await callRoute(routes(), '/batch-jobs', 'POST', {
      priority: 10,
      roleArn: ROLE_ARN,
      operation: { type: 'replaceTags', tags: { team: 'a' } },
      manifest: { source: 'generated', bucket: 'source' },
    });

    // Assert
    expect(controlMock.commandCalls(CreateJobCommand)).toHaveLength(1);
    expect(response.status).toBe(500);
    expect(response.body).toMatchObject({
      error: { message: expect.stringContaining('The job was created, but') as unknown },
    });
  });

  it('should refuse an operation the emulator does not run', async () => {
    const response = await callRoute(routes(), '/batch-jobs', 'POST', {
      priority: 10,
      roleArn: ROLE_ARN,
      operation: { type: 'restore' },
      manifest: { source: 'generated', bucket: 'source' },
    });

    expect(response.status).toBe(400);
    expect(controlMock.commandCalls(CreateJobCommand)).toHaveLength(0);
  });

  it('should run a job and clear its tags', async () => {
    controlMock.on(UpdateJobStatusCommand).resolves({});
    controlMock.on(DeleteJobTaggingCommand).resolves({});

    const run = await callRoute(routes(), `/batch-jobs/${JOB_ID}/status`, 'PUT', {
      status: 'Ready',
    });
    const untag = await callRoute(routes(), `/batch-jobs/${JOB_ID}/tags`, 'PUT', { tags: {} });

    expect([run.status, untag.status]).toEqual([204, 204]);
    expect(controlMock.commandCalls(DeleteJobTaggingCommand)).toHaveLength(1);
  });

  it('should create a role that Batch Operations can assume, and list trusted services', async () => {
    const trustPolicy = encodeURIComponent(
      JSON.stringify({
        Statement: { Principal: { Service: 'batchoperations.s3.amazonaws.com' } },
      }),
    );
    iamMock.on(ListRolesCommand).resolves({
      Roles: [
        {
          Path: '/',
          RoleId: 'AROA1',
          CreateDate: new Date('2026-12-01T10:00:00Z'),
          RoleName: 'batch',
          Arn: ROLE_ARN,
          AssumeRolePolicyDocument: trustPolicy,
        },
      ],
    });
    iamMock.on(CreateRoleCommand).resolves({});

    const listed = await callRoute(routes(), '/batch-operations/service-roles');
    const created = await callRoute(routes(), '/batch-operations/service-roles', 'POST', {
      roleName: 'new-role',
    });

    expect(listed.body).toMatchObject({
      roles: [{ name: 'batch', servicePrincipals: ['batchoperations.s3.amazonaws.com'] }],
    });
    expect(created.status).toBe(201);
    expect(
      iamMock.commandCalls(CreateRoleCommand)[0]?.args[0].input.AssumeRolePolicyDocument,
    ).toContain('batchoperations.s3.amazonaws.com');
  });

  it.each([
    { service: 'batchoperations.s3.amazonaws.com', status: 201 },
    { service: 'lambda.amazonaws.com', status: 409 },
  ])(
    'should answer $status for an existing role name that trusts $service',
    async ({ service, status }) => {
      iamMock.on(CreateRoleCommand).rejects(awsError('EntityAlreadyExistsException', 409));
      iamMock.on(GetRoleCommand).resolves({
        Role: {
          Path: '/',
          RoleId: 'AROA1',
          CreateDate: new Date('2026-12-01T10:00:00Z'),
          RoleName: 'batch',
          Arn: ROLE_ARN,
          AssumeRolePolicyDocument: encodeURIComponent(
            JSON.stringify({ Statement: [{ Principal: { Service: [service] } }] }),
          ),
        },
      });

      const response = await callRoute(routes(), '/batch-operations/service-roles', 'POST', {
        roleName: 'batch',
      });

      expect(response.status).toBe(status);
    },
  );

  it('should say whether it created the role or found it', async () => {
    iamMock
      .on(CreateRoleCommand)
      .resolvesOnce({
        Role: {
          Path: '/',
          RoleId: 'AROA2',
          RoleName: 'new-role',
          Arn: ROLE_ARN,
          CreateDate: new Date(),
        },
      })
      .rejects(awsError('EntityAlreadyExistsException', 409));
    iamMock.on(GetRoleCommand).resolves({
      Role: {
        Path: '/',
        RoleId: 'AROA1',
        CreateDate: new Date('2026-12-01T10:00:00Z'),
        RoleName: 'new-role',
        Arn: ROLE_ARN,
        AssumeRolePolicyDocument: encodeURIComponent(
          JSON.stringify({
            Statement: [{ Principal: { Service: ['batchoperations.s3.amazonaws.com'] } }],
          }),
        ),
      },
    });
    const path = '/batch-operations/service-roles';

    const first = await callRoute(routes(), path, 'POST', { roleName: 'new-role' });
    const second = await callRoute(routes(), path, 'POST', { roleName: 'new-role' });

    expect([first.body, second.body]).toMatchObject([{ created: true }, { created: false }]);
  });

  it.each([
    { description: 'Created by Playground for S3 Batch Operations', status: 204, deletes: 1 },
    { description: 'Created by Playground for Amazon S3 Files', status: 400, deletes: 0 },
    { description: undefined, status: 400, deletes: 0 },
  ])(
    'should delete a role only when Playground made it for the area ($description)',
    async ({ description, status, deletes }) => {
      iamMock.on(GetRoleCommand).resolves({
        Role: {
          Path: '/',
          RoleId: 'AROA1',
          CreateDate: new Date('2026-12-01T10:00:00Z'),
          RoleName: 'batch',
          Arn: ROLE_ARN,
          Description: description,
        },
      });
      iamMock.on(ListRolePoliciesCommand).resolves({ PolicyNames: [] });
      iamMock.on(DeleteRoleCommand).resolves({});

      const response = await callRoute(routes(), '/batch-operations/service-roles/batch', 'DELETE');

      expect(response.status).toBe(status);
      expect(iamMock.commandCalls(DeleteRoleCommand)).toHaveLength(deletes);
    },
  );
});
