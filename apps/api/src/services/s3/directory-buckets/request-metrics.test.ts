import {
  DeleteBucketMetricsConfigurationCommand,
  GetBucketMetricsConfigurationCommand,
  ListBucketMetricsConfigurationsCommand,
  PutBucketMetricsConfigurationCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  awsError,
  callRoute,
  createTestAreaContext,
  withApiErrors,
} from '../shared/area-test-context.js';
import { createDirectoryBucketsRoutes } from './routes.js';

const s3Mock = mockClient(S3Client);
const ACCESS_POINT_ARN =
  'arn:aws:s3express:us-east-1:000000000000:accesspoint/reports--use1-az4--xa-s3';
const PATH = '/directory-buckets/demo--use1-az4--x-s3/metrics';

function routes() {
  return withApiErrors(createDirectoryBucketsRoutes(createTestAreaContext()));
}

describe('S3 directory bucket request metrics routes', () => {
  beforeEach(() => {
    s3Mock.reset();
    s3Mock
      .on(GetBucketMetricsConfigurationCommand)
      .rejects(awsError('NoSuchConfiguration', 404, 'The specified configuration does not exist.'));
  });

  it('should list the filters of every page', async () => {
    s3Mock
      .on(ListBucketMetricsConfigurationsCommand)
      .resolvesOnce({
        MetricsConfigurationList: [{ Id: 'all' }],
        IsTruncated: true,
        NextContinuationToken: 'next',
      })
      .resolves({
        MetricsConfigurationList: [
          { Id: 'logs', Filter: { Prefix: 'logs/' } },
          { Id: 'reports', Filter: { AccessPointArn: ACCESS_POINT_ARN } },
        ],
      });

    const response = await callRoute(routes(), PATH);

    expect(response.body).toEqual({
      filters: [
        { name: 'all', prefix: null, accessPointArn: null },
        { name: 'logs', prefix: 'logs/', accessPointArn: null },
        { name: 'reports', prefix: null, accessPointArn: ACCESS_POINT_ARN },
      ],
    });
  });

  it('should store a filter for a directory and one for the whole bucket', async () => {
    s3Mock.on(PutBucketMetricsConfigurationCommand).resolves({});

    await callRoute(routes(), `${PATH}/logs`, 'PUT', { prefix: 'logs/' });
    await callRoute(routes(), `${PATH}/all`, 'PUT', { prefix: null });

    const calls = s3Mock.commandCalls(PutBucketMetricsConfigurationCommand);
    expect(calls.map((call) => call.args[0].input.MetricsConfiguration)).toEqual([
      { Id: 'logs', Filter: { Prefix: 'logs/' } },
      { Id: 'all', Filter: undefined },
    ]);
  });

  it('should refuse the name of a stored filter, which S3 would replace', async () => {
    s3Mock.on(GetBucketMetricsConfigurationCommand).resolves({
      MetricsConfiguration: { Id: 'logs', Filter: { Prefix: 'archive/' } },
    });

    const response = await callRoute(routes(), `${PATH}/logs`, 'PUT', { prefix: 'logs/' });

    expect(response).toMatchObject({
      status: 409,
      body: { error: { code: 'ConfigurationAlreadyExists' } },
    });
    expect(s3Mock.commandCalls(PutBucketMetricsConfigurationCommand)).toHaveLength(0);
  });

  it('should refuse a filter name with spaces', async () => {
    const response = await callRoute(routes(), `${PATH}/a%20b`, 'PUT', { prefix: null });

    expect(response.status).toBe(400);
  });

  it('should delete a filter', async () => {
    s3Mock.on(DeleteBucketMetricsConfigurationCommand).resolves({});

    const response = await callRoute(routes(), `${PATH}/logs`, 'DELETE');

    expect(response.status).toBe(204);
    expect(
      s3Mock.commandCalls(DeleteBucketMetricsConfigurationCommand)[0]?.args[0].input,
    ).toMatchObject({ Id: 'logs' });
  });
});
