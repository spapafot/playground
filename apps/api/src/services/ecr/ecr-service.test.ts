import { CloudWatchClient, GetMetricDataCommand } from '@aws-sdk/client-cloudwatch';
import {
  BatchDeleteImageCommand,
  BatchGetImageCommand,
  CreateRepositoryCommand,
  DeleteRepositoryCommand,
  DeleteRepositoryPolicyCommand,
  DescribeImagesCommand,
  DescribeRepositoriesCommand,
  ECRClient,
  GetRepositoryPolicyCommand,
  InvalidParameterException,
  KmsException,
  ListTagsForResourceCommand,
  PutImageScanningConfigurationCommand,
  PutImageTagMutabilityCommand,
  RepositoryPolicyNotFoundException,
  SetRepositoryPolicyCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-ecr';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  createEcrService,
  imageTypeOf,
  toImageSummary,
  toRepositorySummary,
  toSdkTagMutability,
} from './ecr-service.js';

const ecrMock = mockClient(ECRClient);
const cloudWatchMock = mockClient(CloudWatchClient);
const ARN = 'arn:aws:ecr:us-east-1:000000000000:repository/team/app';
const service = createEcrService({
  getClient: () => new ECRClient({ region: 'us-east-1' }),
  getCloudWatchClient: () => new CloudWatchClient({ region: 'us-east-1' }),
  emulatorEndpoint: 'https://127.0.0.1:9297',
  region: 'us-east-1',
  emulatorSessionDirectory: 'C:\\repo\\.emulator\\9297',
});

const appRepository = {
  repositoryName: 'team/app',
  repositoryArn: ARN,
  repositoryUri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/team/app',
  createdAt: new Date('2026-11-20T15:02:28.940Z'),
  imageTagMutability: 'IMMUTABLE_WITH_EXCLUSION' as const,
  imageTagMutabilityExclusionFilters: [{ filterType: 'WILDCARD' as const, filter: 'latest' }],
  encryptionConfiguration: { encryptionType: 'AES256' as const },
};

beforeEach(() => {
  ecrMock.reset();
  cloudWatchMock.reset();
});

describe('the message of a refused request', () => {
  it('should name only the cause when ECR can not use the KMS key', async () => {
    // Arrange
    ecrMock.on(CreateRepositoryCommand).rejects(
      new KmsException({
        message:
          "The Amazon ECR action failed due to a KMS exception: Key 'arn:key' does not exist (Service: AWSKMS; Status Code: 400; Error Code: NotFoundException; Request ID: 1; Proxy: null)",
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act
    const creation = service.createRepository({
      name: 'team/app',
      tagMutability: 'MUTABLE',
      exclusionFilters: [],
      encryptionType: 'KMS',
      kmsKey: 'arn:key',
      scanOnPush: false,
    });

    // Assert
    await expect(creation).rejects.toMatchObject({
      name: 'KmsException',
      message: "Key 'arn:key' does not exist",
      $metadata: { httpStatusCode: 400 },
    });
  });

  it('should name only the cause when ECR refuses a repository policy', async () => {
    // Arrange
    ecrMock.on(GetRepositoryPolicyCommand).resolves({ policyText: '{}' });
    ecrMock.on(SetRepositoryPolicyCommand).rejects(
      new InvalidParameterException({
        message:
          "Invalid parameter at 'PolicyText' failed to satisfy constraint: 'Invalid repository policy provided'",
        $metadata: { httpStatusCode: 400 },
      }),
    );

    // Act and assert
    await expect(service.setPolicy('team/app', '{}', '{}')).rejects.toThrow(
      /^Invalid repository policy provided$/,
    );
  });
});

describe('toRepositorySummary', () => {
  it('should give the URI on the emulator registry host and keep the reported one', () => {
    // Act
    const summary = toRepositorySummary(appRepository, '127.0.0.1:9297');

    // Assert
    expect(summary).toEqual({
      name: 'team/app',
      arn: ARN,
      uri: '127.0.0.1:9297/team/app',
      emulatorUri: '000000000000.dkr.ecr.us-east-1.amazonaws.com/team/app',
      createdAt: '2026-11-20T15:02:28.940Z',
      tagMutability: 'IMMUTABLE',
      tagMutabilityExclusions: ['latest'],
      encryptionType: 'AES256',
      kmsKey: null,
      scanOnPush: false,
    });
  });

  it('should read a repository without exclusions as plain mutable', () => {
    // Act
    const summary = toRepositorySummary(
      { repositoryName: 'web', imageTagMutability: 'MUTABLE' },
      '127.0.0.1:9297',
    );

    // Assert
    expect(summary).toMatchObject({ tagMutability: 'MUTABLE', tagMutabilityExclusions: [] });
  });
});

describe('imageTypeOf', () => {
  it.each([
    [
      'application/vnd.oci.image.manifest.v1+json',
      'application/vnd.oci.image.config.v1+json',
      'Image',
    ],
    ['application/vnd.docker.distribution.manifest.v2+json', undefined, 'Image'],
    ['application/vnd.oci.image.index.v1+json', undefined, 'Image Index'],
    ['application/vnd.docker.distribution.manifest.list.v2+json', undefined, 'Image Index'],
    [
      'application/vnd.oci.image.manifest.v1+json',
      'application/vnd.cncf.helm.config.v1+json',
      'Artifact',
    ],
  ])('should call a %s manifest with a %s config an %s', (manifestType, artifactType, type) => {
    expect(imageTypeOf(manifestType, artifactType)).toBe(type);
  });
});

describe('toSdkTagMutability', () => {
  it('should send the plain setting when there are no exclusion filters', () => {
    expect(toSdkTagMutability({ tagMutability: 'IMMUTABLE', exclusionFilters: [] })).toEqual({
      imageTagMutability: 'IMMUTABLE',
    });
  });

  it('should send the exclusion form with wildcard filters when there are filters', () => {
    expect(
      toSdkTagMutability({ tagMutability: 'MUTABLE', exclusionFilters: ['release-*'] }),
    ).toEqual({
      imageTagMutability: 'MUTABLE_WITH_EXCLUSION',
      imageTagMutabilityExclusionFilters: [{ filterType: 'WILDCARD', filter: 'release-*' }],
    });
  });
});

describe('createEcrService', () => {
  it('should list repositories across pages', async () => {
    // Arrange
    ecrMock
      .on(DescribeRepositoriesCommand)
      .resolvesOnce({ repositories: [appRepository], nextToken: 'page-2' })
      .resolvesOnce({ repositories: [{ repositoryName: 'web' }] });

    // Act
    const repositories = await service.listRepositories();

    // Assert
    expect(repositories.map((repository) => repository.name)).toEqual(['team/app', 'web']);
    expect(ecrMock.commandCalls(DescribeRepositoriesCommand)[1]?.args[0].input.nextToken).toBe(
      'page-2',
    );
  });

  it('should create a repository with the chosen mutability, filters and encryption', async () => {
    // Arrange
    ecrMock.on(CreateRepositoryCommand).resolves({ repository: appRepository });

    // Act
    const repository = await service.createRepository({
      name: 'team/app',
      tagMutability: 'IMMUTABLE',
      exclusionFilters: ['latest'],
      encryptionType: 'KMS',
      kmsKey: 'alias/images',
      scanOnPush: true,
    });

    // Assert
    expect(ecrMock.commandCalls(CreateRepositoryCommand)[0]?.args[0].input).toEqual({
      repositoryName: 'team/app',
      imageTagMutability: 'IMMUTABLE_WITH_EXCLUSION',
      imageTagMutabilityExclusionFilters: [{ filterType: 'WILDCARD', filter: 'latest' }],
      encryptionConfiguration: { encryptionType: 'KMS', kmsKey: 'alias/images' },
      imageScanningConfiguration: { scanOnPush: true },
    });
    expect(repository.uri).toBe('127.0.0.1:9297/team/app');
  });

  it('should change the tag mutability', async () => {
    // Arrange
    ecrMock.on(PutImageTagMutabilityCommand).resolves({});

    // Act
    await service.updateRepository('web', { tagMutability: 'IMMUTABLE', exclusionFilters: [] });

    // Assert
    expect(ecrMock.commandCalls(PutImageTagMutabilityCommand)[0]?.args[0].input).toEqual({
      repositoryName: 'web',
      imageTagMutability: 'IMMUTABLE',
    });
  });

  it('should change scan on push only when it is given', async () => {
    // Arrange
    ecrMock.on(PutImageTagMutabilityCommand).resolves({});
    ecrMock.on(PutImageScanningConfigurationCommand).resolves({});
    const input = { tagMutability: 'MUTABLE' as const, exclusionFilters: [] };

    // Act
    await service.updateRepository('web', input);
    await service.updateRepository('web', { ...input, scanOnPush: false });

    // Assert
    const calls = ecrMock.commandCalls(PutImageScanningConfigurationCommand);
    expect(calls.map((call) => call.args[0].input)).toEqual([
      { repositoryName: 'web', imageScanningConfiguration: { scanOnPush: false } },
    ]);
  });

  it('should delete a repository together with its images', async () => {
    // Arrange
    ecrMock.on(DeleteRepositoryCommand).resolves({});

    // Act
    await service.deleteRepository('web');

    // Assert
    expect(ecrMock.commandCalls(DeleteRepositoryCommand)[0]?.args[0].input).toEqual({
      repositoryName: 'web',
      force: true,
    });
  });

  it('should map images with their tags, type, size and pull time', async () => {
    // Arrange
    ecrMock.on(DescribeImagesCommand).resolves({
      imageDetails: [
        {
          imageDigest: 'sha256:aaa',
          imageTags: ['v1', 'latest'],
          imageSizeInBytes: 441_296_281,
          imagePushedAt: new Date('2026-11-20T15:03:43.481Z'),
          lastRecordedPullTime: new Date('2026-11-20T15:03:53.115Z'),
          imageManifestMediaType: 'application/vnd.docker.distribution.manifest.v2+json',
          artifactMediaType: 'application/vnd.docker.container.image.v1+json',
        },
      ],
    });

    // Act
    const images = await service.listImages('web');

    // Assert
    expect(images).toEqual([
      {
        digest: 'sha256:aaa',
        tags: ['v1', 'latest'],
        type: 'Image',
        pushedAt: '2026-11-20T15:03:43.481Z',
        sizeInBytes: 441_296_281,
        lastPulledAt: '2026-11-20T15:03:53.115Z',
        manifestMediaType: 'application/vnd.docker.distribution.manifest.v2+json',
        artifactMediaType: 'application/vnd.docker.container.image.v1+json',
      },
    ]);
  });

  it('should add the manifest to an image detail', async () => {
    // Arrange
    ecrMock.on(DescribeImagesCommand).resolves({ imageDetails: [{ imageDigest: 'sha256:aaa' }] });
    ecrMock
      .on(BatchGetImageCommand)
      .resolves({ images: [{ imageManifest: '{"schemaVersion":2}' }] });

    // Act
    const image = await service.getImage('web', 'sha256:aaa');

    // Assert
    expect(image.manifest).toBe('{"schemaVersion":2}');
    expect(ecrMock.commandCalls(BatchGetImageCommand)[0]?.args[0].input.imageIds).toEqual([
      { imageDigest: 'sha256:aaa' },
    ]);
  });

  it('should report deleted images once each and the failures per digest', async () => {
    // Arrange
    ecrMock.on(BatchDeleteImageCommand).resolves({
      imageIds: [
        { imageDigest: 'sha256:aaa', imageTag: 'v1' },
        { imageDigest: 'sha256:aaa', imageTag: 'latest' },
      ],
      failures: [
        {
          imageId: { imageDigest: 'sha256:bbb' },
          failureCode: 'ImageNotFound',
          failureReason: 'Requested image not found',
        },
      ],
    });

    // Act
    const result = await service.deleteImages('web', ['sha256:aaa', 'sha256:bbb']);

    // Assert
    expect(result).toEqual({
      deleted: ['sha256:aaa'],
      failures: [
        { digest: 'sha256:bbb', code: 'ImageNotFound', reason: 'Requested image not found' },
      ],
    });
  });

  it('should answer no policy when the repository has none', async () => {
    // Arrange
    ecrMock
      .on(GetRepositoryPolicyCommand)
      .rejects(new RepositoryPolicyNotFoundException({ message: 'none', $metadata: {} }));

    // Act
    const policy = await service.getPolicy('web');

    // Assert
    expect(policy).toBeNull();
  });

  it('should write and delete nothing when the policy changed since the page loaded it', async () => {
    // Arrange
    ecrMock.on(GetRepositoryPolicyCommand).resolves({ policyText: '{"Statement":[]}' });
    const refusal = {
      name: 'ChangedSinceOpened',
      message: expect.stringContaining(
        'The repository policy changed since you opened this page.',
      ) as string,
      $metadata: { httpStatusCode: 409 },
    };

    // Act and assert
    await expect(service.setPolicy('web', '{}', '{}')).rejects.toMatchObject(refusal);
    await expect(service.setPolicy('web', '{}', null)).rejects.toMatchObject(refusal);
    await expect(service.deletePolicy('web', '{}')).rejects.toMatchObject(refusal);
    expect(ecrMock.commandCalls(SetRepositoryPolicyCommand)).toHaveLength(0);
    expect(ecrMock.commandCalls(DeleteRepositoryPolicyCommand)).toHaveLength(0);
  });

  it('should save and delete a policy that only has another formatting', async () => {
    // Arrange
    ecrMock.on(GetRepositoryPolicyCommand).resolves({ policyText: '{ "Statement" : [ ] }' });

    // Act
    await service.setPolicy('web', '{}', '{"Statement":[]}');
    await service.deletePolicy('web', '{"Statement":[]}');

    // Assert
    expect(ecrMock.commandCalls(SetRepositoryPolicyCommand)[0]?.args[0].input).toEqual({
      repositoryName: 'web',
      policyText: '{}',
    });
    expect(ecrMock.commandCalls(DeleteRepositoryPolicyCommand)).toHaveLength(1);
  });

  it('should remove dropped tags and write changed ones', async () => {
    // Arrange
    ecrMock.on(DescribeRepositoriesCommand).resolves({ repositories: [appRepository] });
    ecrMock.on(ListTagsForResourceCommand).resolves({
      tags: [
        { Key: 'team', Value: 'probe' },
        { Key: 'env', Value: 'dev' },
      ],
    });
    ecrMock.on(UntagResourceCommand).resolves({});
    ecrMock.on(TagResourceCommand).resolves({});

    // Act
    await service.setTags('team/app', { env: 'prod', owner: 'me' });

    // Assert
    expect(ecrMock.commandCalls(UntagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: ARN,
      tagKeys: ['team'],
    });
    expect(ecrMock.commandCalls(TagResourceCommand)[0]?.args[0].input).toEqual({
      resourceArn: ARN,
      tags: [
        { Key: 'env', Value: 'prod' },
        { Key: 'owner', Value: 'me' },
      ],
    });
  });

  it('should read the pull counts as one ascending Sum series of RepositoryPullCount', async () => {
    // Arrange
    cloudWatchMock.on(GetMetricDataCommand).resolves({
      MetricDataResults: [
        {
          Id: 'pullCount',
          Timestamps: [new Date('2026-11-20T15:04:00Z'), new Date('2026-11-20T15:03:00Z')],
          Values: [2, 1],
        },
      ],
    });
    const window = {
      startTime: new Date('2026-11-20T12:00:00Z'),
      endTime: new Date('2026-11-20T15:00:00Z'),
      period: 60,
    };

    // Act
    const metrics = await service.getPullCounts('web', window);

    // Assert
    expect(metrics).toEqual([
      {
        id: 'pullCount',
        label: 'Repository pull count',
        points: [
          { timestamp: '2026-11-20T15:03:00.000Z', value: 1 },
          { timestamp: '2026-11-20T15:04:00.000Z', value: 2 },
        ],
      },
    ]);
    const query = cloudWatchMock.commandCalls(GetMetricDataCommand)[0]?.args[0].input;
    expect(query?.MetricDataQueries?.[0]?.MetricStat).toEqual({
      Metric: {
        Namespace: 'AWS/ECR',
        MetricName: 'RepositoryPullCount',
        Dimensions: [{ Name: 'RepositoryName', Value: 'web' }],
      },
      Period: 60,
      Stat: 'Sum',
    });
  });

  it('should give the registry host and the emulator CLI files with forward slashes', () => {
    // Act
    const registry = service.getRegistry();

    // Assert
    expect(registry).toEqual({
      host: '127.0.0.1:9297',
      endpoint: 'https://127.0.0.1:9297',
      region: 'us-east-1',
      configFile: expect.stringMatching(/\.emulator\/9297\/config$/),
      credentialsFile: expect.stringMatching(/\.emulator\/9297\/emulator_credentials$/),
      caFile: expect.stringMatching(/\.emulator\/9297\/ca\.pem$/),
    });
    expect(registry.caFile).not.toContain('\\');
  });

  it('should map an image summary without optional fields to nulls', () => {
    expect(toImageSummary({ imageDigest: 'sha256:ccc' })).toMatchObject({
      tags: [],
      pushedAt: null,
      sizeInBytes: null,
      lastPulledAt: null,
    });
  });
});
