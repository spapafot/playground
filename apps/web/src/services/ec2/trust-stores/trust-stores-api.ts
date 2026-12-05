import { request } from '../../../api/client';
import type { Ec2Tag } from '../shared/ec2-shared-types';

/** Mirrors of the DTOs of /api/ec2/trust-stores. */
export interface TrustStoreSummary {
  name: string;
  arn: string;
  /** ACTIVE or CREATING */
  status: string | null;
  numberOfCaCertificates: number | null;
  totalRevokedEntries: number | null;
}

export interface TrustStoreAssociation {
  resourceArn: string;
}

export interface CaBundleInput {
  s3Uri: string;
  objectVersion?: string;
}

export interface CreateTrustStoreInput extends CaBundleInput {
  name: string;
  tags: Ec2Tag[];
}

const TRUST_STORES_PATH = '/ec2/trust-stores';

function trustStorePath(name: string, suffix = ''): string {
  return `${TRUST_STORES_PATH}/${encodeURIComponent(name)}${suffix}`;
}

export const trustStoresApi = {
  listTrustStores: async (): Promise<TrustStoreSummary[]> =>
    (await request<{ trustStores: TrustStoreSummary[] }>(TRUST_STORES_PATH)).trustStores,

  createTrustStore: async (input: CreateTrustStoreInput): Promise<TrustStoreSummary> =>
    (
      await request<{ trustStore: TrustStoreSummary }>(TRUST_STORES_PATH, {
        method: 'POST',
        body: input,
      })
    ).trustStore,

  getTrustStore: async (name: string): Promise<TrustStoreSummary> =>
    (await request<{ trustStore: TrustStoreSummary }>(trustStorePath(name))).trustStore,

  deleteTrustStore: (name: string): Promise<void> =>
    request<void>(trustStorePath(name), { method: 'DELETE' }),

  updateCaBundle: (name: string, input: CaBundleInput): Promise<void> =>
    request<void>(trustStorePath(name, '/ca-bundle'), { method: 'PUT', body: input }),

  listAssociations: async (name: string): Promise<TrustStoreAssociation[]> =>
    (
      await request<{ associations: TrustStoreAssociation[] }>(
        trustStorePath(name, '/associations'),
      )
    ).associations,

  getTags: async (name: string): Promise<Ec2Tag[]> =>
    (await request<{ tags: Ec2Tag[] }>(trustStorePath(name, '/tags'))).tags,

  setTags: (name: string, tags: Ec2Tag[]): Promise<void> =>
    request<void>(trustStorePath(name, '/tags'), { method: 'PUT', body: { tags } }),
};
