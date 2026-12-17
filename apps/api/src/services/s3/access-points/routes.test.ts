import {
  CreateAccessPointCommand,
  DeleteAccessPointCommand,
  GetAccessPointCommand,
  GetAccessPointPolicyCommand,
  GetAccessPointPolicyStatusCommand,
  ListAccessPointsCommand,
  ListTagsForResourceCommand,
  PutAccessPointPolicyCommand,
  S3ControlClient,
  TagResourceCommand,
  UntagResourceCommand,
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
import { createAccessPointsRoutes } from './routes.js';

const controlMock = mockClient(S3ControlClient);
const NAME = 'demo-ap';
const ARN = `arn:aws:s3:us-east-1:${TEST_ACCOUNT_ID}:accesspoint/${NAME}`;
const BLOCK_ALL = {
  blockPublicAcls: true,
  ignorePublicAcls: true,
  blockPublicPolicy: true,
  restrictPublicBuckets: true,
};
const SDK_ACCESS_POINT = {
  Name: NAME,
  Bucket: 'demo',
  BucketAccountId: TEST_ACCOUNT_ID,
  NetworkOrigin: 'Internet' as const,
  Alias: 'demo-ap-abc-s3alias',
  AccessPointArn: ARN,
};

function routes() {
  return withApiErrors(createAccessPointsRoutes(createTestAreaContext()));
}

describe('S3 access point routes', () => {
  beforeEach(() => {
    controlMock.reset();
    controlMock.on(GetAccessPointCommand).resolves({
      ...SDK_ACCESS_POINT,
      CreationDate: new Date('2026-12-01T10:00:00Z'),
      PublicAccessBlockConfiguration: { BlockPublicAcls: true, IgnorePublicAcls: true },
    });
    controlMock
      .on(GetAccessPointPolicyCommand)
      .rejects(awsError('NoSuchAccessPointPolicy', 404, 'No policy'));
    controlMock
      .on(GetAccessPointPolicyStatusCommand)
      .rejects(awsError('NoSuchAccessPointPolicy', 404, 'No policy'));
    controlMock.on(ListTagsForResourceCommand).resolves({ Tags: [{ Key: 'team', Value: 'a' }] });
  });

  describe('GET /access-points', () => {
    it('should collect every page', async () => {
      controlMock
        .on(ListAccessPointsCommand)
        .resolvesOnce({ AccessPointList: [SDK_ACCESS_POINT], NextToken: 'next' })
        .resolves({
          AccessPointList: [
            {
              ...SDK_ACCESS_POINT,
              Name: 'vpc-ap',
              NetworkOrigin: 'VPC',
              VpcConfiguration: { VpcId: 'vpc-1' },
            },
          ],
        });

      const response = await callRoute(routes(), '/access-points?bucket=demo');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        accessPoints: [
          { name: NAME, bucket: 'demo', networkOrigin: 'Internet', vpcId: null, arn: ARN },
          { name: 'vpc-ap', networkOrigin: 'VPC', vpcId: 'vpc-1' },
        ],
      });
      expect(controlMock.commandCalls(ListAccessPointsCommand)[0]?.args[0].input).toMatchObject({
        AccountId: TEST_ACCOUNT_ID,
        Bucket: 'demo',
      });
    });

    it('should answer an empty list when the emulator does not know the bucket', async () => {
      controlMock
        .on(ListAccessPointsCommand)
        .rejects(awsError('InvalidRequest', 400, 'No access point attached to this bucket'));

      const response = await callRoute(routes(), '/access-points?bucket=gone');

      expect(response).toEqual({ status: 200, body: { accessPoints: [] } });
    });
  });

  describe('GET /access-points/:name', () => {
    it('should answer no policy as null', async () => {
      const response = await callRoute(routes(), `/access-points/${NAME}`);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        accessPoint: {
          name: NAME,
          creationDate: '2026-12-01T10:00:00.000Z',
          policy: null,
          isPolicyPublic: false,
          publicAccessBlock: { blockPublicAcls: true, restrictPublicBuckets: false },
          tags: { team: 'a' },
        },
      });
    });

    it('should answer 404 when the access point does not exist', async () => {
      controlMock.on(GetAccessPointCommand).rejects(awsError('NoSuchAccessPoint', 404));

      const response = await callRoute(routes(), '/access-points/gone');

      expect(response.status).toBe(404);
    });
  });

  describe('POST /access-points', () => {
    it('should create a VPC access point with its policy and tags', async () => {
      controlMock.on(CreateAccessPointCommand).resolves({ AccessPointArn: ARN });
      controlMock.on(PutAccessPointPolicyCommand).resolves({});

      const response = await callRoute(routes(), '/access-points', 'POST', {
        name: NAME,
        bucket: 'demo',
        vpcId: 'vpc-12ab',
        publicAccessBlock: { ...BLOCK_ALL, blockPublicPolicy: false },
        policy: '{"Version":"2012-10-17"}',
        tags: { team: 'a' },
      });

      expect(response.status).toBe(201);
      expect(controlMock.commandCalls(CreateAccessPointCommand)[0]?.args[0].input).toEqual({
        AccountId: TEST_ACCOUNT_ID,
        Name: NAME,
        Bucket: 'demo',
        VpcConfiguration: { VpcId: 'vpc-12ab' },
        PublicAccessBlockConfiguration: {
          BlockPublicAcls: true,
          IgnorePublicAcls: true,
          BlockPublicPolicy: false,
          RestrictPublicBuckets: true,
        },
        Tags: [{ Key: 'team', Value: 'a' }],
      });
      expect(controlMock.commandCalls(PutAccessPointPolicyCommand)).toHaveLength(1);
    });

    it('should remove the access point again when its policy is refused', async () => {
      controlMock.on(CreateAccessPointCommand).resolves({ AccessPointArn: ARN });
      controlMock.on(PutAccessPointPolicyCommand).rejects(awsError('MalformedPolicy'));
      controlMock.on(DeleteAccessPointCommand).resolves({});

      const response = await callRoute(routes(), '/access-points', 'POST', {
        name: NAME,
        bucket: 'demo',
        publicAccessBlock: BLOCK_ALL,
        policy: '{}',
      });

      expect(response).toMatchObject({ status: 400, body: { error: { code: 'MalformedPolicy' } } });
      expect(controlMock.commandCalls(DeleteAccessPointCommand)).toHaveLength(1);
    });

    it.each(['ab', 'Has-Capitals', 'ends-with-', 'taken-s3alias'])(
      'should refuse the name "%s"',
      async (name) => {
        const response = await callRoute(routes(), '/access-points', 'POST', {
          name,
          bucket: 'demo',
          publicAccessBlock: BLOCK_ALL,
        });

        expect(response).toMatchObject({
          status: 400,
          body: { error: { code: 'VALIDATION_ERROR' } },
        });
      },
    );
  });

  describe('PUT /access-points/:name/tags', () => {
    it('should remove missing keys and set changed ones', async () => {
      controlMock.on(UntagResourceCommand).resolves({});
      controlMock.on(TagResourceCommand).resolves({});

      const response = await callRoute(routes(), `/access-points/${NAME}/tags`, 'PUT', {
        tags: { stage: 'dev' },
      });

      expect(response.status).toBe(204);
      expect(controlMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toMatchObject({
        ResourceArn: ARN,
        TagKeys: ['team'],
      });
      expect(controlMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toMatchObject({
        ResourceArn: ARN,
        Tags: [{ Key: 'stage', Value: 'dev' }],
      });
    });
  });
});
