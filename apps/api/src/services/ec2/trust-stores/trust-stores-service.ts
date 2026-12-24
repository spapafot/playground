import {
  AddTrustStoreRevocationsCommand,
  CreateTrustStoreCommand,
  DeleteTrustStoreCommand,
  DescribeTrustStoresCommand,
  type DescribeTrustStoreRevocation,
  type ElasticLoadBalancingV2Client,
  GetTrustStoreCaCertificatesBundleCommand,
  GetTrustStoreRevocationContentCommand,
  ModifyTrustStoreCommand,
  RemoveTrustStoreRevocationsCommand,
  type RevocationContent,
  RevocationType,
  type TrustStore,
  type TrustStoreAssociation,
  type TrustStoreRevocation,
  paginateDescribeTrustStoreAssociations,
  paginateDescribeTrustStoreRevocations,
  paginateDescribeTrustStores,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { readS3Text, type S3ObjectLocation } from '../../shared/s3-text.js';
import { checkTruststore, InvalidTruststoreError } from '../../shared/truststore.js';
import type { Ec2Context } from '../ec2-context.js';
import type { Ec2Tag } from '../ec2-mappers.js';
import {
  assertNameIsFree,
  getElbv2Tags,
  LoadBalancingRequestError,
  setElbv2Tags,
  toElbv2Tags,
  withPlainError,
} from '../load-balancers/load-balancing-helpers.js';
import { checkRevocationList, MAX_REVOCATION_LIST_BYTES, pemFileError } from './revocation-list.js';

/** What the CA bundle is called in the messages of the shared truststore check. */
const CA_BUNDLE_LABEL = 'CA bundle';
const TRUST_STORE_NAME = { label: 'trust store', errorName: 'DuplicateTrustStoreName' } as const;
const MAX_CA_BUNDLE_BYTES = 1024 * 1024;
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

export interface TrustStoreRevocationSummary {
  revocationId: number;
  /** CRL is the only type. */
  type: string;
  numberOfRevokedEntries: number | null;
}

/** A file for the browser to save. */
export interface PemFile {
  fileName: string;
  content: string;
}

/** A PEM file in S3: the console's "S3 URI" and optional object version. */
export interface PemObjectInput {
  s3Uri: string;
  objectVersion?: string;
}

export interface CreateTrustStoreInput extends PemObjectInput {
  name: string;
  revocations: PemObjectInput[];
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

export function toTrustStoreRevocation(
  revocation: DescribeTrustStoreRevocation | TrustStoreRevocation,
): TrustStoreRevocationSummary {
  return {
    revocationId: revocation.RevocationId ?? 0,
    type: revocation.RevocationType ?? RevocationType.CRL,
    numberOfRevokedEntries: revocation.NumberOfRevokedEntries ?? null,
  };
}

/** "s3://bucket/prefix/object" as the bucket and the key. */
export function parseS3Uri(uri: string): { bucket: string; key: string } {
  const match = S3_URI_PATTERN.exec(uri);
  if (!match?.[1] || !match[2]) {
    throw new LoadBalancingRequestError('ValidationError', `'${uri}' is not an S3 URI`);
  }
  return { bucket: match[1], key: match[2] };
}

/**
 * The emulator answers a download link for the S3 object that the file was read from, on its own
 * address, which a browser cannot open. The API reads that object instead.
 */
export function parseDownloadLocation(location: string): S3ObjectLocation {
  const { pathname, searchParams } = new URL(location);
  const [, bucket = '', ...keySegments] = pathname.split('/');
  return {
    bucket: decodeURIComponent(bucket),
    key: keySegments.map(decodeURIComponent).join('/'),
    versionId: searchParams.get('versionId') ?? undefined,
  };
}

export function createTrustStoresService(clients: Pick<Ec2Context, 'elbv2' | 's3'>) {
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

  /** The fields of a CA bundle that was read and checked, so an error can name the broken block. */
  async function checkedBundleFields(input: PemObjectInput) {
    const { bucket, key } = parseS3Uri(input.s3Uri);
    const checkedVersion = await checkTruststore(
      clients.s3(),
      input.s3Uri,
      input.objectVersion,
      CA_BUNDLE_LABEL,
    ).catch((error: unknown) => {
      if (!(error instanceof InvalidTruststoreError)) throw error;
      throw pemFileError('', error.isAboutVersion ? 'objectVersion' : 's3Uri', error.message);
    });
    return {
      CaCertificatesBundleS3Bucket: bucket,
      CaCertificatesBundleS3Key: key,
      CaCertificatesBundleS3ObjectVersion: input.objectVersion || checkedVersion,
    };
  }

  async function checkedRevocationContent(
    input: PemObjectInput,
    path = '',
  ): Promise<RevocationContent> {
    const { bucket, key } = parseS3Uri(input.s3Uri);
    const versionId = input.objectVersion || undefined;
    const checkedVersion = await checkRevocationList(
      clients.s3(),
      { bucket, key, versionId },
      path,
    );
    return {
      S3Bucket: bucket,
      S3Key: key,
      S3ObjectVersion: versionId ?? checkedVersion,
      RevocationType: RevocationType.CRL,
    };
  }

  /** The emulator takes one revocation list per call. */
  async function sendRevocation(
    arn: string,
    content: RevocationContent,
  ): Promise<TrustStoreRevocationSummary> {
    const response = await getClient().send(
      new AddTrustStoreRevocationsCommand({ TrustStoreArn: arn, RevocationContents: [content] }),
    );
    return toTrustStoreRevocation(response.TrustStoreRevocations?.[0] ?? {});
  }

  async function createTrustStore(input: CreateTrustStoreInput): Promise<TrustStoreSummary> {
    await assertNameIsFree(TRUST_STORE_NAME, input.name, findTrustStore);
    const bundle = await checkedBundleFields(input);
    const revocations: RevocationContent[] = [];
    for (const [index, revocation] of input.revocations.entries()) {
      revocations.push(await checkedRevocationContent(revocation, `revocations.${index}.`));
    }
    const response = await getClient().send(
      new CreateTrustStoreCommand({
        Name: input.name,
        ...bundle,
        Tags: input.tags.length > 0 ? toElbv2Tags(input.tags) : undefined,
      }),
    );
    const trustStore = response.TrustStores?.[0] ?? {};
    const arn = trustStore.TrustStoreArn ?? '';
    try {
      for (const revocation of revocations) await sendRevocation(arn, revocation);
    } catch (error) {
      // A trust store without its revocation lists would accept the revoked certificates
      await getClient()
        .send(new DeleteTrustStoreCommand({ TrustStoreArn: arn }))
        .catch(() => undefined);
      throw error;
    }
    return toTrustStoreSummary(trustStore);
  }

  async function updateCaBundle(name: string, input: PemObjectInput): Promise<void> {
    const arn = await trustStoreArn(name);
    await getClient().send(
      new ModifyTrustStoreCommand({ TrustStoreArn: arn, ...(await checkedBundleFields(input)) }),
    );
  }

  async function readDownload(
    location: string | undefined,
    maxBytes: number,
    label: string,
  ): Promise<string> {
    const object = await readS3Text(clients.s3(), parseDownloadLocation(location ?? ''), maxBytes);
    if (object.status === 'ok') return object.text;
    throw new LoadBalancingRequestError(
      'DownloadUnavailable',
      object.status === 'too-large'
        ? `The S3 object of the ${label} is too large to download.`
        : `The S3 object of the ${label} was deleted, and the emulator keeps no copy of it.`,
    );
  }

  async function getCaBundle(name: string): Promise<PemFile> {
    const response = await getClient().send(
      new GetTrustStoreCaCertificatesBundleCommand({ TrustStoreArn: await trustStoreArn(name) }),
    );
    return {
      fileName: `${name}-ca-bundle.pem`,
      content: await readDownload(response.Location, MAX_CA_BUNDLE_BYTES, CA_BUNDLE_LABEL),
    };
  }

  async function listRevocations(name: string): Promise<TrustStoreRevocationSummary[]> {
    const revocations: TrustStoreRevocationSummary[] = [];
    for await (const page of paginateDescribeTrustStoreRevocations(
      { client: getClient() },
      { TrustStoreArn: await trustStoreArn(name) },
    )) {
      revocations.push(...(page.TrustStoreRevocations ?? []).map(toTrustStoreRevocation));
    }
    return revocations;
  }

  async function addRevocation(
    name: string,
    input: PemObjectInput,
  ): Promise<TrustStoreRevocationSummary> {
    const arn = await trustStoreArn(name);
    return sendRevocation(arn, await checkedRevocationContent(input));
  }

  async function getRevocationContent(name: string, revocationId: number): Promise<PemFile> {
    const response = await getClient().send(
      new GetTrustStoreRevocationContentCommand({
        TrustStoreArn: await trustStoreArn(name),
        RevocationId: revocationId,
      }),
    );
    return {
      fileName: `${name}-revocation-list-${revocationId}.pem`,
      content: await readDownload(
        response.Location,
        MAX_REVOCATION_LIST_BYTES,
        'certificate revocation list',
      ),
    };
  }

  async function removeRevocation(name: string, revocationId: number): Promise<void> {
    await getClient().send(
      new RemoveTrustStoreRevocationsCommand({
        TrustStoreArn: await trustStoreArn(name),
        RevocationIds: [revocationId],
      }),
    );
  }

  async function deleteTrustStore(name: string): Promise<void> {
    const arn = await trustStoreArn(name);
    await withPlainError(
      'TrustStoreInUseException',
      () => `A listener verifies its clients with ${name}. Change that listener first.`,
      () => getClient().send(new DeleteTrustStoreCommand({ TrustStoreArn: arn })),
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
    getCaBundle,
    listRevocations,
    addRevocation,
    getRevocationContent,
    removeRevocation,
    deleteTrustStore,
    listAssociations,
    getTags,
    setTags,
  };
}

export type TrustStoresService = ReturnType<typeof createTrustStoresService>;
