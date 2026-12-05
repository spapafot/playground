import {
  CreateTrustStoreCommand,
  DescribeTrustStoreAssociationsCommand,
  DescribeTrustStoresCommand,
  ElasticLoadBalancingV2Client,
  ElasticLoadBalancingV2ServiceException,
  ModifyTrustStoreCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createTrustStoresRoutes } from './routes.js';

const TS_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:truststore/clients/0a1b2c3d';
const LISTENER_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:listener/app/web/1/2';

const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const routes = createTrustStoresRoutes(createTestContext());

const trustStore = {
  Name: 'clients',
  TrustStoreArn: TS_ARN,
  Status: 'ACTIVE' as const,
  NumberOfCaCertificates: 1,
  TotalRevokedEntries: 0,
};

beforeEach(() => {
  elbv2Mock.reset();
});

describe('trust store routes', () => {
  it('should create a trust store from the bucket and key of the S3 URI', async () => {
    // Arrange
    elbv2Mock
      .on(CreateTrustStoreCommand)
      .resolves({ TrustStores: [{ ...trustStore, Status: 'CREATING' }] });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'clients',
      s3Uri: 's3://lc-bundles/ca/bundle.pem',
      objectVersion: 'v1',
      tags: [{ key: 'env', value: 'dev' }],
    });

    // Assert
    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      trustStore: {
        name: 'clients',
        arn: TS_ARN,
        status: 'CREATING',
        numberOfCaCertificates: 1,
        totalRevokedEntries: 0,
      },
    });
    expect(elbv2Mock.commandCalls(CreateTrustStoreCommand)[0]?.args[0].input).toEqual({
      Name: 'clients',
      CaCertificatesBundleS3Bucket: 'lc-bundles',
      CaCertificatesBundleS3Key: 'ca/bundle.pem',
      CaCertificatesBundleS3ObjectVersion: 'v1',
      Tags: [{ Key: 'env', Value: 'dev' }],
    });
  });

  it('should refuse a URI that is not an S3 URI', async () => {
    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'clients',
      s3Uri: 'https://lc-bundles.s3.amazonaws.com/bundle.pem',
    });

    // Assert
    expect(response.status).toBe(400);
    expect(elbv2Mock.commandCalls(CreateTrustStoreCommand)).toHaveLength(0);
  });

  it('should update the CA bundle of the named trust store', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock.on(ModifyTrustStoreCommand).resolves({});

    // Act
    const response = await callRoutes(routes, '/clients/ca-bundle', 'PUT', {
      s3Uri: 's3://lc-bundles/new.pem',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(elbv2Mock.commandCalls(ModifyTrustStoreCommand)[0]?.args[0].input).toEqual({
      TrustStoreArn: TS_ARN,
      CaCertificatesBundleS3Bucket: 'lc-bundles',
      CaCertificatesBundleS3Key: 'new.pem',
      CaCertificatesBundleS3ObjectVersion: undefined,
    });
  });

  it('should list the associations', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock
      .on(DescribeTrustStoreAssociationsCommand)
      .resolves({ TrustStoreAssociations: [{ ResourceArn: LISTENER_ARN }] });

    // Act
    const response = await callRoutes(routes, '/clients/associations');

    // Assert
    expect(response.body).toEqual({ associations: [{ resourceArn: LISTENER_ARN }] });
  });

  it('should answer 404 for a missing trust store', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).rejects(
      new ElasticLoadBalancingV2ServiceException({
        name: 'TrustStoreNotFoundException',
        message: 'One or more trust stores not found',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/clients');

    // Assert
    expect(response.status).toBe(404);
  });
});
