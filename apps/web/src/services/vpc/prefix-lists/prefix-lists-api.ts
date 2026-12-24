import { request } from '../../../api/client';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { createResourceApi } from '../resource-api';

export type PrefixListAddressFamily = 'IPv4' | 'IPv6';

/** Mirrors PrefixListSummary of /api/vpc/managed-prefix-lists. */
export interface PrefixListSummary {
  prefixListId: string;
  name: string | null;
  arn: string | null;
  addressFamily: string | null;
  /** Null for the lists of AWS, like the version. */
  maxEntries: number | null;
  state: string | null;
  stateMessage: string | null;
  version: number | null;
  ownerId: string | null;
  /** The lists of AWS are read-only. */
  isAwsManaged: boolean;
  tags: Ec2Tag[];
}

export interface PrefixListEntry {
  cidr: string;
  description: string | null;
}

/** The entries and the version they belong to, null for a list of AWS. */
export interface PrefixListContents {
  version: number | null;
  entries: PrefixListEntry[];
}

export interface PrefixListAssociation {
  /** A route table or a security group. */
  resourceId: string;
  ownerId: string | null;
}

export interface CreatePrefixListInput {
  name: string;
  addressFamily: PrefixListAddressFamily;
  maxEntries: number;
  entries: PrefixListEntry[];
  tags: Ec2Tag[];
}

/** What to change. The API keeps the name or the entries when they are left out. */
export interface UpdatePrefixListInput {
  name?: string;
  contents?: {
    entries: PrefixListEntry[];
    /** The version the entries were edited from; the API refuses an older one. */
    version: number;
  };
}

export interface RestorePrefixListInput {
  version: number;
  /** The current version that the page showed; the API refuses an older one. */
  currentVersion: number;
}

const resourceApi = createResourceApi<PrefixListSummary, CreatePrefixListInput>({
  segment: 'managed-prefix-lists',
  singular: 'prefixList',
  plural: 'prefixLists',
});

export const prefixListsApi = {
  ...resourceApi,

  /** The entries of a version, the current one by default. */
  getContents: (id: string, version?: number): Promise<PrefixListContents> => {
    const query = version === undefined ? '' : `?version=${version}`;
    return request<PrefixListContents>(`${resourceApi.pathOf(id)}/entries${query}`);
  },

  listAssociations: async (id: string): Promise<PrefixListAssociation[]> => {
    const path = `${resourceApi.pathOf(id)}/associations`;
    return (await request<{ associations: PrefixListAssociation[] }>(path)).associations;
  },

  update: (id: string, input: UpdatePrefixListInput): Promise<void> =>
    request<void>(resourceApi.pathOf(id), { method: 'PATCH', body: input }),

  resize: (id: string, maxEntries: number): Promise<void> =>
    request<void>(`${resourceApi.pathOf(id)}/max-entries`, { method: 'PUT', body: { maxEntries } }),

  restore: (id: string, input: RestorePrefixListInput): Promise<void> =>
    request<void>(`${resourceApi.pathOf(id)}/restore`, { method: 'POST', body: input }),
};
