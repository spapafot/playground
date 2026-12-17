import {
  DeleteBucketCorsCommand,
  DeleteBucketPolicyCommand,
  GetBucketAclCommand,
  PutBucketAclCommand,
  PutBucketCorsCommand,
  PutBucketOwnershipControlsCommand,
  PutBucketPolicyCommand,
  PutPublicAccessBlockCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { awsError, callRoute, createTestS3Context, withApiErrors } from '../s3-test-context.js';
import { createPermissionsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const BUCKET_PATH = '/buckets/photos';

function send(path: string, method: string, body?: unknown) {
  const routes = withApiErrors(createPermissionsRoutes(createTestS3Context()));
  return callRoute(routes, `${BUCKET_PATH}${path}`, method, body);
}

describe('S3 permissions routes', () => {
  beforeEach(() => {
    s3Mock.reset();
  });

  it('should store the four public access settings', async () => {
    s3Mock.on(PutPublicAccessBlockCommand).resolves({});

    const response = await send('/public-access-block', 'PUT', {
      blockPublicAcls: true,
      ignorePublicAcls: false,
      blockPublicPolicy: true,
      restrictPublicBuckets: false,
    });

    expect(response.status).toBe(204);
    expect(s3Mock.commandCalls(PutPublicAccessBlockCommand)[0]?.args[0].input).toEqual({
      Bucket: 'photos',
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        IgnorePublicAcls: false,
        BlockPublicPolicy: true,
        RestrictPublicBuckets: false,
      },
    });
  });

  it('should pass on the reason S3 refuses a policy', async () => {
    s3Mock
      .on(PutBucketPolicyCommand)
      .rejects(awsError('AccessDenied', 403, 'public policies are blocked'));

    const response = await send('/policy', 'PUT', { policy: '{}' });

    expect(response).toMatchObject({
      status: 403,
      body: { error: { code: 'AccessDenied', message: 'public policies are blocked' } },
    });
  });

  it('should delete the policy', async () => {
    s3Mock.on(DeleteBucketPolicyCommand).resolves({});

    const response = await send('/policy', 'DELETE');

    expect(response.status).toBe(204);
    expect(s3Mock.commandCalls(DeleteBucketPolicyCommand)).toHaveLength(1);
  });

  it('should refuse an ownership rule S3 does not have', async () => {
    const response = await send('/ownership', 'PUT', { ownership: 'Nobody' });

    expect(response.status).toBe(400);
    expect(s3Mock.commandCalls(PutBucketOwnershipControlsCommand)).toHaveLength(0);
  });

  it('should write the ACL with the owner S3 reports', async () => {
    s3Mock.on(GetBucketAclCommand).resolves({ Owner: { ID: 'owner-id' } });
    s3Mock.on(PutBucketAclCommand).resolves({});

    const response = await send('/acl', 'PUT', {
      grants: [{ grantee: 'log-delivery', permissions: ['WRITE', 'READ_ACP'] }],
    });

    expect(response.status).toBe(204);
    const input = s3Mock.commandCalls(PutBucketAclCommand)[0]?.args[0].input;
    expect(input?.AccessControlPolicy?.Owner).toEqual({ ID: 'owner-id' });
    expect(input?.AccessControlPolicy?.Grants?.map((grant) => grant.Permission)).toEqual([
      'WRITE',
      'READ_ACP',
    ]);
  });

  it('should refuse a grant to another account without its canonical ID', async () => {
    const response = await send('/acl', 'PUT', {
      grants: [{ grantee: 'account', permissions: ['READ'] }],
    });

    expect(response.status).toBe(400);
  });

  it('should store CORS rules and remove the configuration when there are none', async () => {
    s3Mock.on(PutBucketCorsCommand).resolves({});
    s3Mock.on(DeleteBucketCorsCommand).resolves({});
    const rule = { AllowedMethods: ['GET'], AllowedOrigins: ['*'] };

    await send('/cors', 'PUT', { rules: [rule] });
    await send('/cors', 'PUT', { rules: [] });

    const stored = s3Mock.commandCalls(PutBucketCorsCommand)[0]?.args[0].input;
    expect(stored?.CORSConfiguration).toEqual({ CORSRules: [rule] });
    expect(s3Mock.commandCalls(DeleteBucketCorsCommand)).toHaveLength(1);
  });

  it('should refuse a misspelled CORS rule member', async () => {
    const response = await send('/cors', 'PUT', {
      rules: [{ AllowedMethods: ['GET'], AllowedOrigins: ['*'], AllowedHeader: ['*'] }],
    });

    expect(response.status).toBe(400);
  });
});
