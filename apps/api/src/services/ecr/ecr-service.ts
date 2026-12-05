import path from 'node:path';
import {
  type CloudWatchClient,
  GetMetricDataCommand,
  type MetricDataResult,
} from '@aws-sdk/client-cloudwatch';
import {
  BatchDeleteImageCommand,
  BatchGetImageCommand,
  CreateRepositoryCommand,
  DeleteRepositoryCommand,
  DeleteRepositoryPolicyCommand,
  DescribeImagesCommand,
  DescribeRepositoriesCommand,
  type ECRClient,
  GetRepositoryPolicyCommand,
  type ImageDetail as SdkImageDetail,
  type ImageTagMutability,
  ListTagsForResourceCommand,
  PutImageTagMutabilityCommand,
  type Repository,
  SetRepositoryPolicyCommand,
  TagResourceCommand,
  UntagResourceCommand,
  paginateDescribeImages,
  paginateDescribeRepositories,
} from '@aws-sdk/client-ecr';
import type { MetricPoint, MetricSeries } from '../cloudwatch/metrics/metrics-service.js';
import { importImageArchive, type ImportedImage } from './image-import.js';

const ECR_NAMESPACE = 'AWS/ECR';
const PULL_COUNT_METRIC = 'RepositoryPullCount';
const PULL_COUNT_SERIES_ID = 'pullCount';
const PULL_COUNT_SERIES_LABEL = 'Repository pull count';
const POLICY_NOT_FOUND = 'RepositoryPolicyNotFoundException';
const WILDCARD_FILTER = 'WILDCARD' as const;
// BatchGetImage answers a manifest only in a media type the caller accepts
const ACCEPTED_MANIFEST_MEDIA_TYPES = [
  'application/vnd.docker.distribution.manifest.v1+json',
  'application/vnd.docker.distribution.manifest.v2+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
  'application/vnd.oci.image.manifest.v1+json',
  'application/vnd.oci.image.index.v1+json',
];
const IMAGE_INDEX_MEDIA_TYPES = new Set([
  'application/vnd.oci.image.index.v1+json',
  'application/vnd.docker.distribution.manifest.list.v2+json',
]);
const IMAGE_CONFIG_MEDIA_TYPES = new Set([
  'application/vnd.docker.container.image.v1+json',
  'application/vnd.oci.image.config.v1+json',
]);

/** The console's two choices; the exclusion filters turn either into its *_WITH_EXCLUSION form. */
export type TagMutability = 'MUTABLE' | 'IMMUTABLE';
export type EncryptionType = 'AES256' | 'KMS';
export type ImageType = 'Image' | 'Image Index' | 'Artifact';

export interface RepositorySummary {
  name: string;
  arn: string;
  /** Where docker login and pull reach the repository: the emulator's registry host. */
  uri: string;
  /** What the emulator reports, on a host that does not resolve. */
  emulatorUri: string | null;
  createdAt: string | null;
  tagMutability: TagMutability;
  tagMutabilityExclusions: string[];
  encryptionType: string;
  kmsKey: string | null;
}

export interface ImageSummary {
  digest: string;
  tags: string[];
  type: ImageType;
  pushedAt: string | null;
  sizeInBytes: number | null;
  lastPulledAt: string | null;
  manifestMediaType: string | null;
  artifactMediaType: string | null;
}

export interface ImageDetail extends ImageSummary {
  manifest: string | null;
}

export interface CreateRepositoryInput {
  name: string;
  tagMutability: TagMutability;
  exclusionFilters: string[];
  encryptionType: EncryptionType;
}

export interface TagMutabilityInput {
  tagMutability: TagMutability;
  exclusionFilters: string[];
}

export interface DeleteImagesResult {
  deleted: string[];
  failures: { digest: string; code: string; reason: string }[];
}

/** What the push commands need: the registry and the emulator's own CLI files. */
export interface RegistryInfo {
  host: string;
  endpoint: string;
  region: string;
  configFile: string;
  credentialsFile: string;
  caFile: string;
}

export interface MetricWindow {
  startTime: Date;
  endTime: Date;
  period: number;
}

export interface EcrServiceOptions {
  getClient: () => ECRClient;
  getCloudWatchClient: () => CloudWatchClient;
  emulatorEndpoint: string;
  region: string;
  emulatorSessionDirectory: string;
}

function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

/** "host:port" of an endpoint URL, the form docker login and image references use. */
export function registryHostOf(endpoint: string): string {
  return new URL(endpoint).host;
}

export function toRepositorySummary(
  repository: Repository,
  registryHost: string,
): RepositorySummary {
  const name = repository.repositoryName ?? '';
  const mutability: ImageTagMutability | undefined = repository.imageTagMutability;
  return {
    name,
    arn: repository.repositoryArn ?? '',
    uri: `${registryHost}/${name}`,
    emulatorUri: repository.repositoryUri ?? null,
    createdAt: toIso(repository.createdAt),
    tagMutability: mutability?.startsWith('IMMUTABLE') ? 'IMMUTABLE' : 'MUTABLE',
    tagMutabilityExclusions: (repository.imageTagMutabilityExclusionFilters ?? [])
      .map((filter) => filter.filter ?? '')
      .filter(Boolean),
    encryptionType: repository.encryptionConfiguration?.encryptionType ?? 'AES256',
    kmsKey: repository.encryptionConfiguration?.kmsKey ?? null,
  };
}

export function imageTypeOf(
  manifestMediaType: string | undefined,
  artifactMediaType: string | undefined,
): ImageType {
  if (manifestMediaType && IMAGE_INDEX_MEDIA_TYPES.has(manifestMediaType)) return 'Image Index';
  if (!artifactMediaType || IMAGE_CONFIG_MEDIA_TYPES.has(artifactMediaType)) return 'Image';
  return 'Artifact';
}

export function toImageSummary(image: SdkImageDetail): ImageSummary {
  return {
    digest: image.imageDigest ?? '',
    tags: image.imageTags ?? [],
    type: imageTypeOf(image.imageManifestMediaType, image.artifactMediaType),
    pushedAt: toIso(image.imagePushedAt),
    sizeInBytes: image.imageSizeInBytes ?? null,
    lastPulledAt: toIso(image.lastRecordedPullTime),
    manifestMediaType: image.imageManifestMediaType ?? null,
    artifactMediaType: image.artifactMediaType ?? null,
  };
}

/** The SDK form of the console's mutability choice plus its exclusion filters. */
export function toSdkTagMutability(input: TagMutabilityInput) {
  if (input.exclusionFilters.length === 0) {
    return { imageTagMutability: input.tagMutability };
  }
  return {
    imageTagMutability: `${input.tagMutability}_WITH_EXCLUSION` as const,
    imageTagMutabilityExclusionFilters: input.exclusionFilters.map((filter) => ({
      filterType: WILDCARD_FILTER,
      filter,
    })),
  };
}

export function diffTags(
  current: Record<string, string>,
  desired: Record<string, string>,
): { removedKeys: string[]; changedTags: Record<string, string> } {
  return {
    removedKeys: Object.keys(current).filter((key) => !(key in desired)),
    changedTags: Object.fromEntries(
      Object.entries(desired).filter(([key, value]) => current[key] !== value),
    ),
  };
}

function toMetricPoints(result: MetricDataResult | undefined): MetricPoint[] {
  const timestamps = result?.Timestamps ?? [];
  const values = result?.Values ?? [];
  return timestamps
    .map((timestamp, index) => ({ timestamp: timestamp.toISOString(), value: values[index] }))
    .filter((point): point is MetricPoint => point.value !== undefined)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
}

function toForwardSlashes(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}

function isPolicyNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === POLICY_NOT_FOUND;
}

export function createEcrService(options: EcrServiceOptions) {
  const { getClient, getCloudWatchClient } = options;
  const registryHost = registryHostOf(options.emulatorEndpoint);

  async function listRepositories(): Promise<RepositorySummary[]> {
    const repositories: RepositorySummary[] = [];
    for await (const page of paginateDescribeRepositories({ client: getClient() }, {})) {
      repositories.push(
        ...(page.repositories ?? []).map((repository) =>
          toRepositorySummary(repository, registryHost),
        ),
      );
    }
    return repositories;
  }

  async function countRepositories(): Promise<number> {
    return (await listRepositories()).length;
  }

  async function getRepository(name: string): Promise<RepositorySummary> {
    // DescribeRepositories answers RepositoryNotFoundException for a missing name
    const response = await getClient().send(
      new DescribeRepositoriesCommand({ repositoryNames: [name] }),
    );
    const [repository] = response.repositories ?? [];
    if (!repository) {
      throw Object.assign(new Error(`The repository ${name} does not exist.`), {
        name: 'RepositoryNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    }
    return toRepositorySummary(repository, registryHost);
  }

  async function createRepository(input: CreateRepositoryInput): Promise<RepositorySummary> {
    const response = await getClient().send(
      new CreateRepositoryCommand({
        repositoryName: input.name,
        ...toSdkTagMutability(input),
        encryptionConfiguration: { encryptionType: input.encryptionType },
      }),
    );
    return toRepositorySummary(response.repository ?? { repositoryName: input.name }, registryHost);
  }

  async function updateTagMutability(name: string, input: TagMutabilityInput): Promise<void> {
    await getClient().send(
      new PutImageTagMutabilityCommand({ repositoryName: name, ...toSdkTagMutability(input) }),
    );
  }

  async function deleteRepository(name: string): Promise<void> {
    // The console deletes a repository together with its images
    await getClient().send(new DeleteRepositoryCommand({ repositoryName: name, force: true }));
  }

  async function listImages(repositoryName: string): Promise<ImageSummary[]> {
    const images: ImageSummary[] = [];
    for await (const page of paginateDescribeImages({ client: getClient() }, { repositoryName })) {
      images.push(...(page.imageDetails ?? []).map(toImageSummary));
    }
    return images;
  }

  async function getImageSummary(repositoryName: string, digest: string): Promise<ImageSummary> {
    const response = await getClient().send(
      new DescribeImagesCommand({ repositoryName, imageIds: [{ imageDigest: digest }] }),
    );
    const [image] = response.imageDetails ?? [];
    if (!image) {
      throw Object.assign(new Error(`The image ${digest} does not exist.`), {
        name: 'ImageNotFoundException',
        $metadata: { httpStatusCode: 404 },
      });
    }
    return toImageSummary(image);
  }

  async function getImage(repositoryName: string, digest: string): Promise<ImageDetail> {
    const summary = await getImageSummary(repositoryName, digest);
    const response = await getClient().send(
      new BatchGetImageCommand({
        repositoryName,
        imageIds: [{ imageDigest: digest }],
        acceptedMediaTypes: ACCEPTED_MANIFEST_MEDIA_TYPES,
      }),
    );
    return { ...summary, manifest: response.images?.[0]?.imageManifest ?? null };
  }

  async function deleteImages(
    repositoryName: string,
    digests: readonly string[],
  ): Promise<DeleteImagesResult> {
    const response = await getClient().send(
      new BatchDeleteImageCommand({
        repositoryName,
        imageIds: digests.map((imageDigest) => ({ imageDigest })),
      }),
    );
    return {
      deleted: [...new Set((response.imageIds ?? []).map((id) => id.imageDigest ?? ''))].filter(
        Boolean,
      ),
      failures: (response.failures ?? []).map((failure) => ({
        digest: failure.imageId?.imageDigest ?? '',
        code: failure.failureCode ?? 'Unknown',
        reason: failure.failureReason ?? '',
      })),
    };
  }

  async function importImage(
    repositoryName: string,
    tag: string | undefined,
    archivePath: string,
  ): Promise<{ image: ImageSummary; created: boolean }> {
    const imported: ImportedImage = await importImageArchive(getClient(), {
      repositoryName,
      tag,
      archivePath,
    });
    return {
      image: await getImageSummary(repositoryName, imported.digest),
      created: imported.created,
    };
  }

  async function getPolicy(repositoryName: string): Promise<string | null> {
    try {
      const response = await getClient().send(new GetRepositoryPolicyCommand({ repositoryName }));
      return response.policyText ?? null;
    } catch (error) {
      if (isPolicyNotFound(error)) return null;
      throw error;
    }
  }

  async function setPolicy(repositoryName: string, policyText: string): Promise<void> {
    await getClient().send(new SetRepositoryPolicyCommand({ repositoryName, policyText }));
  }

  async function deletePolicy(repositoryName: string): Promise<void> {
    await getClient().send(new DeleteRepositoryPolicyCommand({ repositoryName }));
  }

  async function getTagsByArn(resourceArn: string): Promise<Record<string, string>> {
    const response = await getClient().send(new ListTagsForResourceCommand({ resourceArn }));
    return Object.fromEntries((response.tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
  }

  async function getTags(repositoryName: string): Promise<Record<string, string>> {
    return getTagsByArn((await getRepository(repositoryName)).arn);
  }

  async function setTags(repositoryName: string, tags: Record<string, string>): Promise<void> {
    const { arn } = await getRepository(repositoryName);
    const { removedKeys, changedTags } = diffTags(await getTagsByArn(arn), tags);
    if (removedKeys.length > 0) {
      await getClient().send(new UntagResourceCommand({ resourceArn: arn, tagKeys: removedKeys }));
    }
    if (Object.keys(changedTags).length > 0) {
      await getClient().send(
        new TagResourceCommand({
          resourceArn: arn,
          tags: Object.entries(changedTags).map(([Key, Value]) => ({ Key, Value })),
        }),
      );
    }
  }

  /** The Summary tab's "Pull counts" widget: one Sum series of AWS/ECR RepositoryPullCount. */
  async function getPullCounts(
    repositoryName: string,
    window: MetricWindow,
  ): Promise<MetricSeries[]> {
    const points: MetricPoint[] = [];
    const seenTokens = new Set<string>();
    let nextToken: string | undefined;
    do {
      const response = await getCloudWatchClient().send(
        new GetMetricDataCommand({
          StartTime: window.startTime,
          EndTime: window.endTime,
          ScanBy: 'TimestampAscending',
          NextToken: nextToken,
          MetricDataQueries: [
            {
              Id: PULL_COUNT_SERIES_ID,
              MetricStat: {
                Metric: {
                  Namespace: ECR_NAMESPACE,
                  MetricName: PULL_COUNT_METRIC,
                  Dimensions: [{ Name: 'RepositoryName', Value: repositoryName }],
                },
                Period: window.period,
                Stat: 'Sum',
              },
            },
          ],
        }),
      );
      points.push(...toMetricPoints(response.MetricDataResults?.[0]));
      nextToken = response.NextToken;
      // A token that comes back again would page forever
      if (nextToken && seenTokens.has(nextToken)) break;
      if (nextToken) seenTokens.add(nextToken);
    } while (nextToken);

    return [
      {
        id: PULL_COUNT_SERIES_ID,
        label: PULL_COUNT_SERIES_LABEL,
        points: points.sort((left, right) => left.timestamp.localeCompare(right.timestamp)),
      },
    ];
  }

  function getRegistry(): RegistryInfo {
    const sessionDirectory = options.emulatorSessionDirectory;
    return {
      host: registryHost,
      endpoint: options.emulatorEndpoint,
      region: options.region,
      configFile: toForwardSlashes(path.join(sessionDirectory, 'config')),
      credentialsFile: toForwardSlashes(path.join(sessionDirectory, 'emulator_credentials')),
      caFile: toForwardSlashes(path.join(sessionDirectory, 'ca.pem')),
    };
  }

  return {
    listRepositories,
    countRepositories,
    getRepository,
    createRepository,
    updateTagMutability,
    deleteRepository,
    listImages,
    getImage,
    deleteImages,
    importImage,
    getPolicy,
    setPolicy,
    deletePolicy,
    getTags,
    setTags,
    getPullCounts,
    getRegistry,
  };
}

export type EcrService = ReturnType<typeof createEcrService>;
