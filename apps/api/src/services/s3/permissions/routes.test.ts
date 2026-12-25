import {
  DeleteBucketCorsCommand,
  DeleteBucketPolicyCommand,
  GetBucketAclCommand,
  GetBucketCorsCommand,
  GetBucketPolicyCommand,
  GetPublicAccessBlockCommand,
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
    s3Mock
      .on(GetPublicAccessBlockCommand)
      .rejects(awsError('NoSuchPublicAccessBlockConfiguration', 404));
    s3Mock.on(GetBucketPolicyCommand).rejects(awsError('NoSuchBucketPolicy', 404));
    s3Mock.on(GetBucketCorsCommand).rejects(awsError('NoSuchCORSConfiguration', 404));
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

  it('should keep the public access settings that a request leaves out', async () => {
    s3Mock.on(PutPublicAccessBlockCommand).resolves({});
    s3Mock.on(GetPublicAccessBlockCommand).resolves({
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        IgnorePublicAcls: false,
        BlockPublicPolicy: true,
        RestrictPublicBuckets: true,
      },
    });

    const response = await send('/public-access-block', 'PUT', { blockPublicAcls: false });
    const empty = await send('/public-access-block', 'PUT', {});

    expect([response.status, empty.status]).toEqual([204, 400]);
    const { input } = s3Mock.commandCalls(PutPublicAccessBlockCommand)[0]!.args[0];
    expect(input.PublicAccessBlockConfiguration).toEqual({
      BlockPublicAcls: false,
      IgnorePublicAcls: false,
      BlockPublicPolicy: true,
      RestrictPublicBuckets: true,
    });
  });

  it('should refuse to replace a policy that changed since the page was opened', async () => {
    s3Mock.on(PutBucketPolicyCommand).resolves({});
    s3Mock.on(GetBucketPolicyCommand).resolves({ Policy: '{"Statement":[],"Version":"1"}' });

    const outdated = await send('/policy', 'PUT', { policy: '{}', loaded: null });
    const putsBefore = s3Mock.commandCalls(PutBucketPolicyCommand).length;
    // Only the content counts, not the layout or the order of the keys
    const loaded = '{ "Version": "1", "Statement": [] }';
    const current = await send('/policy', 'PUT', { policy: '{}', loaded });

    expect(outdated).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(putsBefore).toBe(0);
    expect(current.status).toBe(204);
  });

  it('should store the first policy of a bucket', async () => {
    s3Mock.on(PutBucketPolicyCommand).resolves({});

    const response = await send('/policy', 'PUT', { policy: '{}', loaded: null });

    expect(response.status).toBe(204);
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

  it('should refuse to replace an ACL that changed since the page was opened', async () => {
    const owner = { ID: 'owner-id' };
    const ownerGrant = {
      Grantee: { Type: 'CanonicalUser', ID: 'owner-id' },
      Permission: 'FULL_CONTROL',
    } as const;
    s3Mock.on(GetBucketAclCommand).resolves({ Owner: owner, Grants: [ownerGrant] });
    s3Mock.on(PutBucketAclCommand).resolves({});
    const everyone = { grantee: 'everyone', canonicalId: null, permissions: ['READ'] };
    const ownerRow = {
      grantee: 'owner',
      canonicalId: 'owner-id',
      permissions: ['READ', 'WRITE', 'READ_ACP', 'WRITE_ACP'],
    };

    const outdated = await send('/acl', 'PUT', {
      grants: [ownerRow],
      loaded: { ownerId: 'owner-id', grants: [ownerRow, everyone] },
    });
    const putsBefore = s3Mock.commandCalls(PutBucketAclCommand).length;
    const current = await send('/acl', 'PUT', {
      grants: [ownerRow, everyone],
      loaded: { ownerId: 'owner-id', grants: [ownerRow] },
    });

    expect(outdated).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(putsBefore).toBe(0);
    expect(current.status).toBe(204);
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

  it('should refuse to replace CORS rules that changed since the page was opened', async () => {
    s3Mock.on(PutBucketCorsCommand).resolves({});
    s3Mock.on(DeleteBucketCorsCommand).resolves({});
    const rule = { AllowedMethods: ['GET'], AllowedOrigins: ['*'] };
    s3Mock.on(GetBucketCorsCommand).resolves({ CORSRules: [rule] });

    const outdated = await send('/cors', 'PUT', { rules: [], loaded: null });
    const deletesBefore = s3Mock.commandCalls(DeleteBucketCorsCommand).length;
    const current = await send('/cors', 'PUT', { rules: [], loaded: JSON.stringify([rule]) });

    expect(outdated).toMatchObject({
      status: 409,
      body: { error: { code: 'ChangedSinceOpened' } },
    });
    expect(deletesBefore).toBe(0);
    expect(current.status).toBe(204);
  });

  it('should refuse a misspelled CORS rule member', async () => {
    const response = await send('/cors', 'PUT', {
      rules: [{ AllowedMethods: ['GET'], AllowedOrigins: ['*'], AllowedHeader: ['*'] }],
    });

    expect(response.status).toBe(400);
  });
});
