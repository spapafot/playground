import {
  CreateTrustStoreCommand,
  DeleteTrustStoreCommand,
  DescribeTrustStoresCommand,
  type ElasticLoadBalancingV2Client,
  ModifyTrustStoreCommand,
  type TrustStore,
  type TrustStoreAssociation,
  paginateDescribeTrustStoreAssociations,
  paginateDescribeTrustStores,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { Ec2Context } from '../ec2-context.js';
import type { Ec2Tag } from '../ec2-mappers.js';
import {
  getElbv2Tags,
  LoadBalancingRequestError,
  setElbv2Tags,
  toElbv2Tags,
} from '../load-balancers/load-balancing-helpers.js';

const S3_URI_PATTERN = /^s3:\/\/([^/]+)\/(.+)$/;

export interface TrustStoreSummary {
  name: string;
  arn: string;
  /** ACTIVE or CREATING */
  status: string | null;
  numberOfCaCertificates: number | null;
  totalRevokedEntries: number | null;
}

export interface TrustStoreAssociationSummary {
  resourceArn: string;
}

/** Where the CA bundle is: the console's "S3 URI" and optional object version. */
export interface CaBundleInput {
  s3Uri: string;
  objectVersion?: string;
}

export interface CreateTrustStoreInput extends CaBundleInput {
  name: string;
  tags: Ec2Tag[];
}

export function toTrustStoreSummary(trustStore: TrustStore): TrustStoreSummary {
  return {
    name: trustStore.Name ?? '',
    arn: trustStore.TrustStoreArn ?? '',
    status: trustStore.Status ?? null,
    numberOfCaCertificates: trustStore.NumberOfCaCertificates ?? null,
    totalRevokedEntries: trustStore.TotalRevokedEntries ?? null,
  };
}

export function toTrustStoreAssociation(
  association: TrustStoreAssociation,
): TrustStoreAssociationSummary {
  return { resourceArn: association.ResourceArn ?? '' };
}

/** "s3://bucket/prefix/object" as the bucket and the key. */
export function parseS3Uri(uri: string): { bucket: string; key: string } {
  const match = S3_URI_PATTERN.exec(uri);
  if (!match?.[1] || !match[2]) {
    throw new LoadBalancingRequestError('ValidationError', `'${uri}' is not an S3 URI`);
  }
  return { bucket: match[1], key: match[2] };
}

function bundleFields(input: CaBundleInput) {
  const { bucket, key } = parseS3Uri(input.s3Uri);
  return {
    CaCertificatesBundleS3Bucket: bucket,
    CaCertificatesBundleS3Key: key,
    CaCertificatesBundleS3ObjectVersion: input.objectVersion || undefined,
  };
}

export function createTrustStoresService(clients: Pick<Ec2Context, 'elbv2'>) {
  const getClient: () => ElasticLoadBalancingV2Client = clients.elbv2;

  async function findTrustStore(name: string): Promise<TrustStore> {
    const response = await getClient().send(new DescribeTrustStoresCommand({ Names: [name] }));
    const trustStore = response.TrustStores?.[0];
    if (!trustStore?.TrustStoreArn) {
      throw new LoadBalancingRequestError('TrustStoreNotFound', `Trust store '${name}' not found`);
    }
    return trustStore;
  }

  async function trustStoreArn(name: string): Promise<string> {
    return (await findTrustStore(name)).TrustStoreArn ?? '';
  }

  async function listTrustStores(): Promise<TrustStoreSummary[]> {
    const trustStores: TrustStoreSummary[] = [];
    for await (const page of paginateDescribeTrustStores({ client: getClient() }, {})) {
      trustStores.push(...(page.TrustStores ?? []).map(toTrustStoreSummary));
    }
    return trustStores.sort((left, right) => left.name.localeCompare(right.name));
  }

  async function getTrustStore(name: string): Promise<TrustStoreSummary> {
    return toTrustStoreSummary(await findTrustStore(name));
  }

  async function createTrustStore(input: CreateTrustStoreInput): Promise<TrustStoreSummary> {
    const response = await getClient().send(
      new CreateTrustStoreCommand({
        Name: input.name,
        ...bundleFields(input),
        Tags: input.tags.length > 0 ? toElbv2Tags(input.tags) : undefined,
      }),
    );
    return toTrustStoreSummary(response.TrustStores?.[0] ?? {});
  }

  async function updateCaBundle(name: string, input: CaBundleInput): Promise<void> {
    await getClient().send(
      new ModifyTrustStoreCommand({
        TrustStoreArn: await trustStoreArn(name),
        ...bundleFields(input),
      }),
    );
  }

  async function deleteTrustStore(name: string): Promise<void> {
    await getClient().send(
      new DeleteTrustStoreCommand({ TrustStoreArn: await trustStoreArn(name) }),
    );
  }

  async function listAssociations(name: string): Promise<TrustStoreAssociationSummary[]> {
    const associations: TrustStoreAssociationSummary[] = [];
    for await (const page of paginateDescribeTrustStoreAssociations(
      { client: getClient() },
      { TrustStoreArn: await trustStoreArn(name) },
    )) {
      associations.push(...(page.TrustStoreAssociations ?? []).map(toTrustStoreAssociation));
    }
    return associations;
  }

  async function getTags(name: string): Promise<Ec2Tag[]> {
    return getElbv2Tags(getClient(), await trustStoreArn(name));
  }

  async function setTags(name: string, tags: Ec2Tag[]): Promise<void> {
    await setElbv2Tags(getClient(), await trustStoreArn(name), tags);
  }

  return {
    listTrustStores,
    getTrustStore,
    createTrustStore,
    updateCaBundle,
    deleteTrustStore,
    listAssociations,
    getTags,
    setTags,
  };
}

export type TrustStoresService = ReturnType<typeof createTrustStoresService>;
