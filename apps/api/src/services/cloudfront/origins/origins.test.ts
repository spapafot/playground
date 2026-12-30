import { CloudFrontClient, type Origin } from '@aws-sdk/client-cloudfront';
import { GetBucketPolicyCommand, PutBucketPolicyCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  cloudFrontError,
  createTestRoutes,
  DISTRIBUTION_ARN,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
  without,
} from '../test-distribution.js';
import { applyOrigin, newOrigin, toOrigin, toOriginGroup } from './origin-settings.js';

const cloudFront = mockClient(CloudFrontClient);
const s3 = mockClient(S3Client);
const send = createTestRoutes();
const PATH = `/distributions/${DISTRIBUTION_ID}`;
const config = fullConfig();
const [bucket, api] = config.Origins!.Items as [Origin, Origin];

beforeEach(() => {
  cloudFront.reset();
  s3.reset();
  mockDistribution(cloudFront, config);
});

describe('settings of an origin', () => {
  it('should leave an origin alone that did not change', () => {
    for (const origin of [bucket, api])
      expect(applyOrigin(origin, toOrigin(origin))).toEqual(origin);
  });

  it('should change only the edited settings and keep what no form shows', async () => {
    // Arrange
    const loaded = toOrigin(api);

    // Act
    const { status } = await send('PUT', `${PATH}/origins`, {
      ...loaded,
      keepAliveTimeout: 20,
      customHeaders: [{ name: 'x-secret', value: 'a b' }],
      loaded,
    });

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([
      {
        ...config,
        Origins: {
          Quantity: 2,
          Items: [
            bucket,
            {
              ...api,
              CustomHeaders: {
                Quantity: 1,
                Items: [{ HeaderName: 'x-secret', HeaderValue: 'a b' }],
              },
              CustomOriginConfig: { ...api.CustomOriginConfig, OriginKeepaliveTimeout: 20 },
            },
          ],
        },
      },
    ]);
  });

  it('should turn a bucket into a custom origin with the settings of one', async () => {
    // Arrange
    const loaded = toOrigin(bucket);

    // Act
    await send('PUT', `${PATH}/origins`, {
      ...loaded,
      kind: 'custom',
      domainName: 'shop.s3-website-us-east-1.amazonaws.com',
      originAccessControlId: null,
      protocolPolicy: 'http-only',
      httpPort: 80,
      httpsPort: 443,
      sslProtocols: ['TLSv1.2'],
      keepAliveTimeout: 5,
      ipAddressType: 'ipv4',
      httpVersion: 'http1.1',
      loaded,
    });

    // Assert
    const saved = savedConfigs(cloudFront)[0]?.Origins?.Items?.[0];
    expect(saved?.S3OriginConfig).toBeUndefined();
    expect(saved?.CustomOriginConfig).toEqual({
      HTTPPort: 80,
      HTTPSPort: 443,
      OriginProtocolPolicy: 'http-only',
      OriginSslProtocols: { Quantity: 1, Items: ['TLSv1.2'] },
      OriginReadTimeout: 40,
      OriginKeepaliveTimeout: 5,
      IpAddressType: 'ipv4',
      OriginHttpVersion: 'http1.1',
    });
  });

  it('should keep the VPC origin of an origin, and nothing beside it', () => {
    // Arrange
    const stored: Origin = {
      ...without(bucket, 'S3OriginConfig'),
      VpcOriginConfig: { VpcOriginId: 'vo_1', OriginReadTimeout: 30, OriginKeepaliveTimeout: 5 },
    };
    const settings = toOrigin(stored);

    // Act
    const moved = applyOrigin(stored, { ...settings, domainName: 'other.example.com' });
    const replaced = applyOrigin(stored, { ...settings, kind: 'custom' });

    // Assert
    expect(moved).toEqual({ ...stored, DomainName: 'other.example.com' });
    expect(replaced.CustomOriginConfig).toBeDefined();
    expect(replaced.VpcOriginConfig).toBeUndefined();
  });

  it('should refuse the save of an origin whose domain was changed elsewhere', async () => {
    // Arrange
    const loaded = { ...toOrigin(api), domainName: 'old.example.com' };

    // Act
    const { status, body } = await send('PUT', `${PATH}/origins`, {
      ...loaded,
      protocolPolicy: 'http-only',
      loaded,
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toContain('The origin api changed since you opened this page');
  });

  it('should save another setting of an origin with a domain that the form would refuse', async () => {
    // Arrange
    const odd = { ...api, DomainName: 'http://odd' };
    mockDistribution(cloudFront, { ...config, Origins: { Quantity: 1, Items: [odd] } });
    const loaded = toOrigin(odd);

    // Act
    const { status } = await send('PUT', `${PATH}/origins`, { ...loaded, path: '/v2', loaded });

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)[0]?.Origins?.Items?.[0]).toEqual({ ...odd, OriginPath: '/v2' });
  });

  it('should refuse a header value that fails every request, but keep a stored one', async () => {
    // Arrange
    const broken = { HeaderName: 'X-Team', HeaderValue: 'Gr\u00fcn' };
    const odd = { ...api, CustomHeaders: { Quantity: 1, Items: [broken] } };
    mockDistribution(cloudFront, { ...config, Origins: { Quantity: 1, Items: [odd] } });
    const loaded = toOrigin(odd);
    const save = (value: string) =>
      send('PUT', `${PATH}/origins`, {
        ...loaded,
        customHeaders: [...loaded.customHeaders, { name: 'X-Shop', value }],
        loaded,
      });

    // Act
    const refused = [await save('two\nlines'), await save('caf\u00e9')];
    const saved = await save('blue');

    // Assert
    expect(refused.map(({ status }) => status)).toEqual([400, 400]);
    expect(refused[0]?.body.error.message).toMatch(/^The value of X-Shop can have only ASCII/);
    expect(saved.status).toBe(204);
    expect(savedConfigs(cloudFront).map((saved) => saved?.Origins?.Items?.[0])).toEqual([
      {
        ...odd,
        CustomHeaders: {
          Quantity: 2,
          Items: [broken, { HeaderName: 'X-Shop', HeaderValue: 'blue' }],
        },
      },
    ]);
  });

  it('should answer 404 for an origin that is gone', async () => {
    // Arrange
    const loaded = { ...toOrigin(api), id: 'gone' };

    // Act
    const { status, body } = await send('PUT', `${PATH}/origins`, { ...loaded, loaded });

    // Assert
    expect(status).toBe(404);
    expect(body.error.message).toBe('The origin gone does not exist.');
  });
});

describe('new and deleted origins', () => {
  it('should add an origin after the others', async () => {
    // Arrange
    const added = { ...toOrigin(bucket), id: 'second', shieldRegion: null };

    // Act
    const { status, body } = await send('POST', `${PATH}/origins`, added);

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({ origin: { id: 'second' } });
    expect(savedConfigs(cloudFront)[0]).toEqual({
      ...config,
      Origins: { Quantity: 3, Items: [bucket, api, newOrigin(added)] },
    });
  });

  it('should refuse the name of an origin or of an origin group', async () => {
    for (const id of ['api', 'both']) {
      const { status, body } = await send('POST', `${PATH}/origins`, { ...toOrigin(api), id });
      expect(status).toBe(409);
      expect(body.error.message).toContain(`named ${id}`);
    }
  });

  it.each(['http://api.example.com', 'api.example.com/v1', 'api example', ''])(
    'should refuse the domain "%s", which the emulator would take',
    async (domainName) => {
      const { status } = await send('POST', `${PATH}/origins`, {
        ...toOrigin(api),
        id: 'new',
        domainName,
      });
      expect(status).toBe(400);
    },
  );

  it('should name what still uses an origin', async () => {
    // Act
    const { status, body } = await send('DELETE', `${PATH}/origins/bucket`);

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toBe(
      "The origin bucket can't be deleted, because it is used by the origin group both, the behavior /images/*.",
    );
  });

  it('should delete an unused origin whose name has a slash', async () => {
    // Arrange
    const unused = { ...api, Id: 'a/b c' };
    mockDistribution(cloudFront, {
      ...config,
      Origins: { Quantity: 3, Items: [bucket, api, unused] },
    });

    // Act
    const { status } = await send('DELETE', `${PATH}/origins/${encodeURIComponent('a/b c')}`);

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([config]);
  });
});

describe('origin groups', () => {
  const group = config.OriginGroups!.Items![0]!;

  it('should change the status codes and keep the selection criteria', async () => {
    // Arrange
    const loaded = toOriginGroup(group);

    // Act
    await send('PUT', `${PATH}/origin-groups`, { ...loaded, statusCodes: [404, 503], loaded });

    // Assert
    expect(savedConfigs(cloudFront)).toEqual([
      {
        ...config,
        OriginGroups: {
          Quantity: 1,
          Items: [
            { ...group, FailoverCriteria: { StatusCodes: { Quantity: 2, Items: [404, 503] } } },
          ],
        },
      },
    ]);
  });

  it('should add a group of two different origins', async () => {
    // Act
    const same = await send('POST', `${PATH}/origin-groups`, {
      id: 'new',
      originIds: ['api', 'api'],
      statusCodes: [404],
    });
    const added = await send('POST', `${PATH}/origin-groups`, {
      id: 'new',
      originIds: ['api', 'bucket'],
      statusCodes: [404],
    });

    // Assert
    expect(same.status).toBe(400);
    expect(added.status).toBe(201);
    expect(savedConfigs(cloudFront)[0]?.OriginGroups?.Items?.[1]).toEqual({
      Id: 'new',
      Members: { Quantity: 2, Items: [{ OriginId: 'api' }, { OriginId: 'bucket' }] },
      FailoverCriteria: { StatusCodes: { Quantity: 1, Items: [404] } },
    });
  });

  it('should not delete a group that a behavior uses', async () => {
    // Act
    const { status, body } = await send('DELETE', `${PATH}/origin-groups/both`);

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toContain('used by the behavior Default (*)');
  });
});

describe('access to the bucket of an origin', () => {
  const ACCESS_PATH = `${PATH}/origins/bucket/bucket-access`;

  it('should answer with the policy to copy when the bucket has none', async () => {
    // Arrange
    s3.on(GetBucketPolicyCommand).rejects(cloudFrontError('NoSuchBucketPolicy', 404));

    // Act
    const { body } = await send('GET', ACCESS_PATH);

    // Assert
    expect(body.bucketAccess).toMatchObject({
      bucketName: 'shop',
      access: 'missing',
      canGrant: true,
    });
    expect(JSON.parse(body.bucketAccess.policy).Statement[0].Condition).toEqual({
      StringEquals: { 'AWS:SourceArn': DISTRIBUTION_ARN },
    });
  });

  it('should recognize a statement that was pasted with another Sid', async () => {
    // Arrange
    s3.on(GetBucketPolicyCommand).resolves({
      Policy: JSON.stringify({
        Statement: {
          Sid: 'Own',
          Effect: 'Allow',
          Principal: { Service: 'cloudfront.amazonaws.com' },
          Action: 's3:GetObject',
          Resource: 'arn:aws:s3:::shop/*',
          Condition: { ArnLike: { 'AWS:SourceArn': DISTRIBUTION_ARN } },
        },
      }),
    });

    // Act
    const { body } = await send('GET', ACCESS_PATH);

    // Assert
    expect(body.bucketAccess).toMatchObject({ access: 'granted', canGrant: false });
  });

  it('should add the statement and keep the others', async () => {
    // Arrange
    const other = { Sid: 'Other', Effect: 'Deny', Principal: '*', Action: 's3:PutObject' };
    s3.on(GetBucketPolicyCommand).resolves({
      Policy: JSON.stringify({ Version: '2008-10-17', Id: 'own', Statement: [other] }),
    });

    // Act
    const { status } = await send('POST', ACCESS_PATH);

    // Assert
    expect(status).toBe(204);
    const policy = JSON.parse(
      s3.commandCalls(PutBucketPolicyCommand)[0]?.args[0].input.Policy ?? '',
    );
    expect(policy).toMatchObject({ Version: '2008-10-17', Id: 'own' });
    expect(policy.Statement).toHaveLength(2);
    expect(policy.Statement[0]).toEqual(other);
  });

  it('should refuse an origin that is no bucket', async () => {
    const { status, body } = await send('GET', `${PATH}/origins/api/bucket-access`);
    expect(status).toBe(400);
    expect(body.error.message).toBe('The origin api is not an S3 bucket.');
  });
});
