import {
  AddTrustStoreRevocationsCommand,
  CreateTrustStoreCommand,
  DeleteTrustStoreCommand,
  DescribeTrustStoreAssociationsCommand,
  DescribeTrustStoreRevocationsCommand,
  DescribeTrustStoresCommand,
  ElasticLoadBalancingV2Client,
  ElasticLoadBalancingV2ServiceException,
  GetTrustStoreCaCertificatesBundleCommand,
  GetTrustStoreRevocationContentCommand,
  ModifyTrustStoreCommand,
  RemoveTrustStoreRevocationsCommand,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import {
  GetObjectCommand,
  type GetObjectCommandOutput,
  NoSuchKey,
  S3Client,
  S3ServiceException,
} from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createTrustStoresRoutes } from './routes.js';
import { createTestCa, createTestRevocationList } from './test-ca-certificate.js';

const TS_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:truststore/clients/0a1b2c3d';
const LISTENER_ARN = 'arn:aws:elasticloadbalancing:us-east-1:000000000000:listener/app/web/1/2';

const CA = createTestCa('Test CA');
const REVOCATION_LIST = createTestRevocationList(CA, [7]);
const elbv2Mock = mockClient(ElasticLoadBalancingV2Client);
const s3Mock = mockClient(S3Client);
const routes = createTrustStoresRoutes(createTestContext());

const trustStore = {
  Name: 'clients',
  TrustStoreArn: TS_ARN,
  Status: 'ACTIVE' as const,
  NumberOfCaCertificates: 1,
  TotalRevokedEntries: 0,
};

/** Stubs an S3 object; without one, GetObject answers NoSuchKey. */
function storeObject(key: string, text: string, versionId?: string): void {
  s3Mock.on(GetObjectCommand, { Key: key }).resolves({
    Body: { transformToString: () => Promise.resolve(text) } as GetObjectCommandOutput['Body'],
    ContentLength: Buffer.byteLength(text),
    VersionId: versionId,
  });
}

beforeEach(() => {
  elbv2Mock.reset();
  s3Mock.reset();
  s3Mock
    .on(GetObjectCommand)
    .rejects(new NoSuchKey({ message: 'The specified key does not exist.', $metadata: {} }));
  storeObject('ca/bundle.pem', CA.certificate);
  elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [] });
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
    storeObject('new.pem', CA.certificate, 'v2');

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
      // The version that was checked, so the emulator reads the same bytes
      CaCertificatesBundleS3ObjectVersion: 'v2',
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

  it.each([
    ['is cut off', CA.certificate.slice(0, 400), 'must hold only PEM certificates'],
    [
      'has a certificate that is cut off',
      CA.certificate.split('\n').toSpliced(5, 6).join('\n'),
      'Certificate 1 of the CA bundle is not a valid PEM certificate.',
    ],
    ['holds no certificate', '', 'The CA bundle holds no PEM certificates.'],
  ])('should never hand the emulator a CA bundle that %s', async (_name, text, message) => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    storeObject('broken.pem', text);
    elbv2Mock
      .on(DescribeTrustStoresCommand, { Names: ['new-clients'] })
      .resolves({ TrustStores: [] });
    const s3Uri = 's3://lc-bundles/broken.pem';

    // Act
    const created = await callRoutes(routes, '/', 'POST', { name: 'new-clients', s3Uri });
    const updated = await callRoutes(routes, '/clients/ca-bundle', 'PUT', { s3Uri });

    // Assert
    expect([created.status, updated.status]).toEqual([400, 400]);
    expect(created.body).toMatchObject({
      error: {
        code: 'VALIDATION_ERROR',
        message: expect.stringMatching(new RegExp(`^s3Uri: .*${message}`)) as string,
      },
    });
    expect(updated.body).toEqual(created.body);
    expect(elbv2Mock.commandCalls(CreateTrustStoreCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(ModifyTrustStoreCommand)).toHaveLength(0);
  });

  it('should name the CA bundle that does not exist', async () => {
    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'clients',
      s3Uri: 's3://lc-bundles/missing.pem',
    });

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: { message: 's3Uri: The CA bundle s3://lc-bundles/missing.pem does not exist.' },
      },
    });
  });

  it('should name the version that the S3 object does not have', async () => {
    // Arrange
    s3Mock.on(GetObjectCommand, { VersionId: 'abc' }).rejects(
      new S3ServiceException({
        name: 'InvalidArgument',
        message: 'Invalid version id specified',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );
    const bundle = { s3Uri: 's3://lc-bundles/ca/bundle.pem' };
    const list = { s3Uri: 's3://lc-bundles/crl.pem', objectVersion: 'abc' };

    // Act
    const ofBundle = await callRoutes(routes, '/', 'POST', {
      name: 'clients',
      ...bundle,
      objectVersion: 'abc',
    });
    const ofList = await callRoutes(routes, '/', 'POST', {
      name: 'clients',
      ...bundle,
      revocations: [list],
    });

    // Assert
    expect([ofBundle, ofList]).toMatchObject([
      {
        status: 400,
        body: {
          error: {
            message:
              'objectVersion: The CA bundle s3://lc-bundles/ca/bundle.pem has no version abc.',
          },
        },
      },
      {
        status: 400,
        body: {
          error: {
            message:
              'revocations.0.objectVersion: The certificate revocation list s3://lc-bundles/crl.pem has no version abc.',
          },
        },
      },
    ]);
  });

  it('should refuse a name that another trust store has, and leave that one alone', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });

    // Act
    const response = await callRoutes(routes, '/', 'POST', {
      name: 'clients',
      s3Uri: 's3://lc-bundles/ca/bundle.pem',
    });

    // Assert
    expect(response).toMatchObject({
      status: 409,
      body: {
        error: {
          code: 'DuplicateTrustStoreName',
          message: "A trust store named 'clients' already exists. Enter another name.",
        },
      },
    });
    expect(elbv2Mock.commandCalls(CreateTrustStoreCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(DeleteTrustStoreCommand)).toHaveLength(0);
  });

  it('should download the CA bundle from the S3 object behind the link of the emulator', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock.on(GetTrustStoreCaCertificatesBundleCommand).resolves({
      Location:
        'https://127.0.0.1:9297/lc-bundles/ca%20files/bundle.pem?versionId=v3&X-Amz-Signature=0',
    });
    storeObject('ca files/bundle.pem', CA.certificate);

    // Act
    const response = await callRoutes(routes, '/clients/ca-bundle');

    // Assert
    expect(response.body).toEqual({
      caBundle: { fileName: 'clients-ca-bundle.pem', content: CA.certificate },
    });
    expect(s3Mock.commandCalls(GetObjectCommand)[0]?.args[0].input).toEqual({
      Bucket: 'lc-bundles',
      Key: 'ca files/bundle.pem',
      VersionId: 'v3',
    });
  });
});

describe('DELETE /trust-stores/:name', () => {
  it('should say in plain words that a listener uses the trust store', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock.on(DeleteTrustStoreCommand).rejects(
      new ElasticLoadBalancingV2ServiceException({
        name: 'TrustStoreInUseException',
        message: `Trust store '${TS_ARN}' is currently in use by a listener`,
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/clients', 'DELETE');

    // Assert
    expect(response.body).toEqual({
      error: {
        code: 'TrustStoreInUseException',
        message: 'A listener verifies its clients with clients. Change that listener first.',
      },
    });
  });
});

describe('trust store revocation routes', () => {
  beforeEach(() => {
    elbv2Mock.on(CreateTrustStoreCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock.on(DeleteTrustStoreCommand).resolves({});
    elbv2Mock.on(AddTrustStoreRevocationsCommand).resolves({
      TrustStoreRevocations: [
        { RevocationId: 1, RevocationType: 'CRL', NumberOfRevokedEntries: 1 },
      ],
    });
    storeObject('crl.pem', REVOCATION_LIST);
    storeObject('second.pem', REVOCATION_LIST, 'v5');
  });

  const createBody = {
    name: 'clients',
    s3Uri: 's3://lc-bundles/ca/bundle.pem',
    revocations: [{ s3Uri: 's3://lc-bundles/crl.pem' }, { s3Uri: 's3://lc-bundles/second.pem' }],
  };

  it('should create a trust store and add its revocation lists one by one', async () => {
    // Act
    const response = await callRoutes(routes, '/', 'POST', createBody);

    // Assert
    expect(response.status).toBe(201);
    expect(
      elbv2Mock
        .commandCalls(AddTrustStoreRevocationsCommand)
        .map((call) => call.args[0].input.RevocationContents),
    ).toEqual([
      [{ S3Bucket: 'lc-bundles', S3Key: 'crl.pem', RevocationType: 'CRL' }],
      [
        {
          S3Bucket: 'lc-bundles',
          S3Key: 'second.pem',
          S3ObjectVersion: 'v5',
          RevocationType: 'CRL',
        },
      ],
    ]);
  });

  it('should create nothing when one of the revocation lists is broken', async () => {
    // Arrange
    storeObject('second.pem', REVOCATION_LIST.slice(0, 200));

    // Act
    const response = await callRoutes(routes, '/', 'POST', createBody);

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: {
        error: {
          code: 'VALIDATION_ERROR',
          message: expect.stringMatching(
            /^revocations\.1\.s3Uri: The certificate revocation list s3:\/\/lc-bundles\/second\.pem must hold/,
          ) as string,
        },
      },
    });
    expect(elbv2Mock.commandCalls(CreateTrustStoreCommand)).toHaveLength(0);
    expect(elbv2Mock.commandCalls(AddTrustStoreRevocationsCommand)).toHaveLength(0);
  });

  it('should delete the new trust store when a revocation list is refused', async () => {
    // Arrange
    elbv2Mock.on(AddTrustStoreRevocationsCommand).rejects(
      new ElasticLoadBalancingV2ServiceException({
        name: 'InvalidRevocationContentException',
        message: 'The provided revocation file is an invalid format',
        $fault: 'client',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const response = await callRoutes(routes, '/', 'POST', createBody);

    // Assert
    expect(response.status).toBe(400);
    expect(elbv2Mock.commandCalls(DeleteTrustStoreCommand)[0]?.args[0].input).toEqual({
      TrustStoreArn: TS_ARN,
    });
  });

  it('should list, add, download and remove a revocation list', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock.on(DescribeTrustStoreRevocationsCommand).resolves({
      TrustStoreRevocations: [
        { RevocationId: 1, RevocationType: 'CRL', NumberOfRevokedEntries: 1 },
      ],
    });
    elbv2Mock
      .on(GetTrustStoreRevocationContentCommand)
      .resolves({ Location: 'https://127.0.0.1:9297/lc-bundles/crl.pem?X-Amz-Signature=0' });
    elbv2Mock.on(RemoveTrustStoreRevocationsCommand).resolves({});
    const revocation = { revocationId: 1, type: 'CRL', numberOfRevokedEntries: 1 };

    // Act
    const listed = await callRoutes(routes, '/clients/revocations');
    const added = await callRoutes(routes, '/clients/revocations', 'POST', {
      s3Uri: 's3://lc-bundles/crl.pem',
    });
    const content = await callRoutes(routes, '/clients/revocations/1/content');
    const removed = await callRoutes(routes, '/clients/revocations/1', 'DELETE');

    // Assert
    expect(listed.body).toEqual({ revocations: [revocation] });
    expect(added).toEqual({ status: 201, body: { revocation } });
    expect(content.body).toEqual({
      revocationList: { fileName: 'clients-revocation-list-1.pem', content: REVOCATION_LIST },
    });
    expect(removed.status).toBe(204);
    expect(elbv2Mock.commandCalls(RemoveTrustStoreRevocationsCommand)[0]?.args[0].input).toEqual({
      TrustStoreArn: TS_ARN,
      RevocationIds: [1],
    });
  });

  it('should say that the object of a revocation list was deleted', async () => {
    // Arrange
    elbv2Mock.on(DescribeTrustStoresCommand).resolves({ TrustStores: [trustStore] });
    elbv2Mock
      .on(GetTrustStoreRevocationContentCommand)
      .resolves({ Location: 'https://127.0.0.1:9297/lc-bundles/gone.pem' });

    // Act
    const response = await callRoutes(routes, '/clients/revocations/1/content');

    // Assert
    expect(response).toMatchObject({
      status: 400,
      body: { error: { code: 'DownloadUnavailable' } },
    });
  });
});
