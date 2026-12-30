import {
  CloudFrontClient,
  CreateDistributionWithTagsCommand,
  CreateOriginAccessControlCommand,
  DeleteDistributionCommand,
  DeleteOriginAccessControlCommand,
  type DistributionSummary,
  GetOriginAccessControlCommand,
  ListDistributionsCommand,
  ListTagsForResourceCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateDistributionCommand,
} from '@aws-sdk/client-cloudfront';
import {
  CloudWatchLogsClient,
  DescribeDeliverySourcesCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import { GetBucketPolicyCommand, PutBucketPolicyCommand, S3Client } from '@aws-sdk/client-s3';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { toBehavior } from '../behaviors/behavior-settings.js';
import { toOrigin } from '../origins/origin-settings.js';
import {
  cloudFrontError,
  createTestRoutes,
  DISTRIBUTION_ARN,
  DISTRIBUTION_ID,
  fullConfig,
  mockDistribution,
  savedConfigs,
  staleETagError,
} from '../test-distribution.js';
import { toSettings } from './distribution-settings.js';

const cloudFront = mockClient(CloudFrontClient);
const s3 = mockClient(S3Client);
const logs = mockClient(CloudWatchLogsClient);
const send = createTestRoutes();
const PATH = `/distributions/${DISTRIBUTION_ID}`;

beforeEach(() => {
  cloudFront.reset();
  s3.reset();
  logs.reset();
});

describe('list of distributions', () => {
  it('should read every page, also one without items, and take the name from the tag', async () => {
    // Arrange
    const summary = {
      Id: 'E1',
      ARN: 'arn:e1',
      DomainName: '127.0.0.1:9300',
      Comment: '',
      Status: 'Deployed',
      Enabled: true,
      Aliases: { Quantity: 1, Items: ['www.example.com'] },
      Origins: { Quantity: 1, Items: [{ Id: 'a', DomainName: 'api.example.com' }] },
      LastModifiedTime: new Date('2026-01-02T03:04:05Z'),
    } as DistributionSummary;
    const page = { Marker: '', MaxItems: 1 };
    cloudFront
      .on(ListDistributionsCommand, { Marker: undefined })
      .resolves({
        DistributionList: {
          ...page,
          Items: [summary],
          IsTruncated: true,
          NextMarker: 'E1',
          Quantity: 1,
        },
      })
      .on(ListDistributionsCommand, { Marker: 'E1' })
      // CloudFront leaves Items out of an empty page
      .resolves({ DistributionList: { ...page, IsTruncated: false, Quantity: 0 } })
      .on(ListTagsForResourceCommand, { Resource: 'arn:e1' })
      .resolves({ Tags: { Items: [{ Key: 'Name', Value: 'shop' }] } });

    // Act
    const { body } = await send('GET', '/distributions');

    // Assert
    expect(body).toEqual({
      distributions: [
        {
          id: 'E1',
          arn: 'arn:e1',
          name: 'shop',
          domainName: '127.0.0.1:9300',
          description: null,
          status: 'Deployed',
          isEnabled: true,
          aliases: ['www.example.com'],
          originDomainNames: ['api.example.com'],
          lastModifiedAt: '2026-01-02T03:04:05.000Z',
        },
      ],
    });
  });

  it('should leave out a distribution that was deleted before its tags were read', async () => {
    // Arrange
    const summaries = ['E1', 'E2'].map((id) => ({
      Id: id,
      ARN: `arn:${id}`,
      Status: 'Deployed',
      Enabled: true,
    })) as DistributionSummary[];
    cloudFront
      .on(ListDistributionsCommand)
      .resolves({
        DistributionList: {
          Marker: '',
          MaxItems: 2,
          IsTruncated: false,
          Quantity: 2,
          Items: summaries,
        },
      })
      .on(ListTagsForResourceCommand)
      .resolves({ Tags: { Items: [] } })
      .on(ListTagsForResourceCommand, { Resource: 'arn:E1' })
      .rejects(cloudFrontError('NoSuchResource', 404));

    // Act
    const { body } = await send('GET', '/distributions');

    // Assert
    expect(body.distributions.map(({ id }: { id: string }) => id)).toEqual(['E2']);
  });
});

describe('one distribution', () => {
  it('should answer with the behaviors in order of precedence, the default one last', async () => {
    // Arrange
    mockDistribution(cloudFront, fullConfig(), { Name: 'shop', team: 'web' });

    // Act
    const { body } = await send('GET', PATH);

    // Assert
    expect(body.distribution).toMatchObject({ name: 'shop', tags: { Name: 'shop', team: 'web' } });
    expect(
      body.distribution.behaviors.map((behavior: { pathPattern: string }) => behavior.pathPattern),
    ).toEqual(['/legacy/*', '/images/*', null]);
  });
});

describe('settings of a distribution', () => {
  it('should save only the changed settings and keep everything else', async () => {
    // Arrange
    const config = fullConfig();
    mockDistribution(cloudFront, config);
    const loaded = toSettings(config);

    // Act
    const { status } = await send('PUT', `${PATH}/settings`, {
      ...loaded,
      description: 'Shop  2',
      isIpv6Enabled: false,
      loaded,
    });

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([
      { ...config, Comment: 'Shop  2', IsIPV6Enabled: false },
    ]);
  });

  it('should not write when nothing changed', async () => {
    // Arrange
    const config = fullConfig();
    mockDistribution(cloudFront, config);
    const loaded = toSettings(config);

    // Act
    const { status } = await send('PUT', `${PATH}/settings`, { ...loaded, loaded });

    // Assert
    expect(status).toBe(204);
    expect(savedConfigs(cloudFront)).toEqual([]);
  });

  it('should keep dedicated IP addresses with another TLS version, and drop them with the certificate', async () => {
    // Arrange
    const config = fullConfig();
    mockDistribution(cloudFront, config);
    const loaded = toSettings(config);

    // Act
    await send('PUT', `${PATH}/settings`, {
      ...loaded,
      minimumProtocolVersion: 'TLSv1.3_2025',
      loaded,
    });
    await send('PUT', `${PATH}/settings`, {
      ...loaded,
      aliases: [],
      certificateArn: null,
      minimumProtocolVersion: null,
      loaded,
    });

    // Assert
    const [newVersion, noCertificate] = savedConfigs(cloudFront);
    expect(newVersion?.ViewerCertificate).toEqual({
      ...config.ViewerCertificate,
      MinimumProtocolVersion: 'TLSv1.3_2025',
    });
    expect(noCertificate?.ViewerCertificate).toEqual({ CloudFrontDefaultCertificate: true });
    expect(noCertificate?.Aliases).toEqual({ Quantity: 0 });
  });

  it('should start again on the newer state when somebody saved in between', async () => {
    // Arrange
    const config = fullConfig();
    mockDistribution(cloudFront, config);
    cloudFront.on(UpdateDistributionCommand).rejectsOnce(staleETagError()).resolves({});
    const loaded = toSettings(config);

    // Act
    const { status } = await send('PUT', `${PATH}/settings`, {
      ...loaded,
      description: 'New',
      loaded,
    });

    // Assert
    expect(status).toBe(204);
    expect(
      cloudFront.commandCalls(UpdateDistributionCommand).map((call) => call.args[0].input.IfMatch),
    ).toEqual(['tag-1', 'tag-2']);
  });

  it('should give up with a message when every attempt meets a newer state', async () => {
    // Arrange
    const config = fullConfig();
    mockDistribution(cloudFront, config);
    cloudFront.on(UpdateDistributionCommand).rejects(staleETagError());
    const loaded = toSettings(config);

    // Act
    const { status, body } = await send('PUT', `${PATH}/settings`, {
      ...loaded,
      description: 'New',
      loaded,
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.code).toBe('ChangedSinceOpened');
  });

  it('should refuse a change of a setting that was changed elsewhere, also only by a blank', async () => {
    // Arrange
    const config = fullConfig();
    const loaded = toSettings(config);
    mockDistribution(cloudFront, { ...config, Comment: 'Shop  ' });

    // Act
    const { status, body } = await send('PUT', `${PATH}/settings`, {
      ...loaded,
      description: 'Mine',
      loaded,
    });

    // Assert
    expect(status).toBe(409);
    expect(body.error.message).toContain('The settings of the distribution changed');
    expect(savedConfigs(cloudFront)).toEqual([]);
  });

  it('should keep an alternate name that was added elsewhere', async () => {
    // Arrange
    const config = fullConfig();
    const loaded = toSettings(config);
    const aliases = { Quantity: 2, Items: ['www.example.com', 'new.example.com'] };
    mockDistribution(cloudFront, { ...config, Aliases: aliases });

    // Act
    await send('PUT', `${PATH}/settings`, {
      ...loaded,
      aliases: ['www.example.com', 'mine.example.com'],
      loaded,
    });

    // Assert
    expect(savedConfigs(cloudFront)[0]?.Aliases?.Items).toEqual([
      'www.example.com',
      'new.example.com',
      'mine.example.com',
    ]);
  });

  it('should refuse a root object with a slash, unless it was stored that way', async () => {
    // Arrange
    const config = { ...fullConfig(), DefaultRootObject: '/index.html' };
    mockDistribution(cloudFront, config);
    const loaded = toSettings(config);

    // Act
    const refused = await send('PUT', `${PATH}/settings`, {
      ...loaded,
      defaultRootObject: '/other.html',
      loaded,
    });
    const saved = await send('PUT', `${PATH}/settings`, { ...loaded, description: 'New', loaded });

    // Assert
    expect(refused.status).toBe(400);
    expect(saved.status).toBe(204);
  });
});

describe('state of a distribution', () => {
  it('should change nothing but the switch', async () => {
    // Arrange
    const config = fullConfig();
    mockDistribution(cloudFront, config);

    // Act
    await send('PUT', `${PATH}/state`, { isEnabled: false });

    // Assert
    expect(savedConfigs(cloudFront)).toEqual([{ ...config, Enabled: false }]);
  });

  it('should delete with the ETag of a fresh read', async () => {
    // Arrange
    mockDistribution(cloudFront, fullConfig());
    cloudFront.on(DeleteDistributionCommand).resolves({});
    logs.on(DescribeDeliverySourcesCommand).resolves({});

    // Act
    const { status } = await send('DELETE', PATH);

    // Assert
    expect(status).toBe(204);
    expect(cloudFront.commandCalls(DeleteDistributionCommand)[0]?.args[0].input).toEqual({
      Id: DISTRIBUTION_ID,
      IfMatch: 'tag-1',
    });
  });

  it('should delete again when it was changed in the moment between', async () => {
    // Arrange
    mockDistribution(cloudFront, fullConfig());
    cloudFront.on(DeleteDistributionCommand).rejectsOnce(staleETagError()).resolves({});
    logs.on(DescribeDeliverySourcesCommand).resolves({});

    // Act
    const { status } = await send('DELETE', PATH);

    // Assert
    expect(status).toBe(204);
    expect(cloudFront.commandCalls(DeleteDistributionCommand)).toHaveLength(2);
  });

  it('should answer 404 for a missing distribution', async () => {
    // Arrange
    cloudFront
      .onAnyCommand()
      .rejects(
        cloudFrontError('NoSuchDistribution', 404, 'The specified distribution is missing.'),
      );

    // Act
    const { status, body } = await send('GET', PATH);

    // Assert
    expect(status).toBe(404);
    expect(body.error.message).toBe('The specified distribution is missing.');
  });
});

describe('tags of a distribution', () => {
  it('should save only the changed tags', async () => {
    // Arrange
    // A stored value that the form would refuse must not stand in the way of its removal
    const tooLong = 'x'.repeat(300);
    mockDistribution(cloudFront, fullConfig(), { Name: 'shop', old: tooLong, elsewhere: 'x' });

    // Act
    const { status } = await send('PUT', `${PATH}/tags`, {
      tags: { Name: 'shop', new: '2' },
      loaded: { Name: 'shop', old: tooLong },
    });

    // Assert
    expect(status).toBe(204);
    expect(cloudFront.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      Resource: DISTRIBUTION_ARN,
      TagKeys: { Items: ['old'] },
    });
    expect(cloudFront.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      Resource: DISTRIBUTION_ARN,
      Tags: { Items: [{ Key: 'new', Value: '2' }] },
    });
  });
});

describe('create distribution', () => {
  const config = fullConfig();
  const bucketOrigin = {
    ...toOrigin(config.Origins!.Items![0]!),
    originAccessControlId: null,
  };
  const behavior = {
    ...toBehavior(config.CacheBehaviors!.Items![1]!),
    pathPattern: null,
    targetOriginId: 'bucket',
  };
  const input = {
    name: 'shop',
    description: 'The shop',
    tags: { team: 'web' },
    origin: bucketOrigin,
    behavior,
    grantsOriginAccess: true,
    webAcl: { kind: 'none' },
  };

  beforeEach(() => {
    mockDistribution(cloudFront, config);
    cloudFront
      .on(CreateOriginAccessControlCommand)
      .resolves({ OriginAccessControl: { Id: 'E1NEW' } })
      .on(GetOriginAccessControlCommand)
      .resolves({ ETag: 'access-tag' })
      .on(CreateDistributionWithTagsCommand)
      .resolves({ Distribution: { Id: DISTRIBUTION_ID, ARN: DISTRIBUTION_ARN } as never });
    s3.on(GetBucketPolicyCommand).rejects(cloudFrontError('NoSuchBucketPolicy', 404));
  });

  it('should make the access control and let the distribution read the bucket', async () => {
    // Act
    const { status, body } = await send('POST', '/distributions', input);

    // Assert
    expect(status).toBe(201);
    expect(body).toEqual({ distribution: { id: DISTRIBUTION_ID } });
    const created = cloudFront.commandCalls(CreateDistributionWithTagsCommand)[0]?.args[0].input
      .DistributionConfigWithTags;
    expect(created?.Tags?.Items).toEqual([
      { Key: 'team', Value: 'web' },
      { Key: 'Name', Value: 'shop' },
    ]);
    expect(created?.DistributionConfig).toMatchObject({
      Comment: 'The shop',
      Enabled: true,
      Origins: { Items: [{ Id: 'bucket', OriginAccessControlId: 'E1NEW' }] },
      DefaultCacheBehavior: { TargetOriginId: 'bucket', CachePolicyId: 'cache' },
    });
    const policy = s3.commandCalls(PutBucketPolicyCommand)[0]?.args[0].input;
    expect(policy?.Bucket).toBe('shop');
    expect(JSON.parse(policy?.Policy ?? '').Statement).toEqual([
      {
        Sid: `AllowCloudFrontServicePrincipal${DISTRIBUTION_ID}`,
        Effect: 'Allow',
        Principal: { Service: 'cloudfront.amazonaws.com' },
        Action: 's3:GetObject',
        Resource: 'arn:aws:s3:::shop/*',
        Condition: { StringEquals: { 'AWS:SourceArn': DISTRIBUTION_ARN } },
      },
    ]);
  });

  it('should remove the distribution and the access control when the bucket policy fails', async () => {
    // Arrange
    s3.on(PutBucketPolicyCommand).rejects(cloudFrontError('AccessDenied', 403, 'Access Denied'));
    // As the emulator answers until the new distribution is deployed
    cloudFront
      .on(DeleteDistributionCommand)
      .rejectsOnce(cloudFrontError('DistributionNotDisabled', 409))
      .resolves({});

    // Act
    const { status, body } = await send('POST', '/distributions', input);

    // Assert
    expect(status).toBe(403);
    expect(body.error.message).toBe('Access Denied');
    expect(savedConfigs(cloudFront)[0]?.Enabled).toBe(false);
    expect(cloudFront.commandCalls(DeleteDistributionCommand)).toHaveLength(2);
    expect(cloudFront.commandCalls(DeleteOriginAccessControlCommand)[0]?.args[0].input).toEqual({
      Id: 'E1NEW',
      IfMatch: 'access-tag',
    });
  });

  it('should make nothing when the policy of the bucket cannot be read', async () => {
    // Arrange
    s3.on(GetBucketPolicyCommand).rejects(
      cloudFrontError('NoSuchBucket', 404, 'The specified bucket does not exist'),
    );

    // Act
    const { status, body } = await send('POST', '/distributions', input);

    // Assert
    expect(status).toBe(404);
    expect(body.error.message).toBe('The specified bucket does not exist');
    expect(cloudFront.commandCalls(CreateOriginAccessControlCommand)).toHaveLength(0);
    expect(cloudFront.commandCalls(CreateDistributionWithTagsCommand)).toHaveLength(0);
  });

  it('should name what stays when it cannot be removed', async () => {
    // Arrange
    s3.on(PutBucketPolicyCommand).rejects(cloudFrontError('AccessDenied', 403, 'Access Denied'));
    cloudFront.on(DeleteDistributionCommand).rejects(cloudFrontError('ServerError', 500));

    // Act
    const { body } = await send('POST', '/distributions', input);

    // Assert
    expect(body.error.message).toContain(`The distribution ${DISTRIBUTION_ID} was created`);
  });

  it('should leave the bucket alone without the grant', async () => {
    // Act
    await send('POST', '/distributions', { ...input, grantsOriginAccess: false });

    // Assert
    expect(cloudFront.commandCalls(CreateOriginAccessControlCommand)).toHaveLength(0);
    expect(s3.calls()).toHaveLength(0);
  });
});
