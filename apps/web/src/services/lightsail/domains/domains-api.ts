import { request } from '../../../api/client';
import { resourceApiPath } from '../lightsail-api';
import type { CertificateSummary } from '../lightsail-types';
import type {
  AliasTarget,
  CreateCertificateInput,
  CreateDomainInput,
  DomainEntryInput,
  DomainEntrySummary,
  DomainSummary,
} from './domains-types';

const domainPath = (name: string): string => resourceApiPath('domains', name);
const entryPath = (domainName: string, entryId: string): string =>
  `${domainPath(domainName)}/entries/${encodeURIComponent(entryId)}`;

/** DNS zones, their records and certificates (the certificate list is lightsailApi's). */
export const domainsApi = {
  listDomains: async (): Promise<DomainSummary[]> =>
    (await request<{ domains: DomainSummary[] }>('/lightsail/domains')).domains,

  getDomain: async (name: string): Promise<DomainSummary> =>
    (await request<{ domain: DomainSummary }>(domainPath(name))).domain,

  createDomain: async (input: CreateDomainInput): Promise<DomainSummary> =>
    (
      await request<{ domain: DomainSummary }>('/lightsail/domains', {
        method: 'POST',
        body: input,
      })
    ).domain,

  deleteDomain: async (name: string): Promise<void> => {
    await request<void>(domainPath(name), { method: 'DELETE' });
  },

  createEntry: async (domainName: string, entry: DomainEntryInput): Promise<DomainEntrySummary> =>
    (
      await request<{ entry: DomainEntrySummary }>(`${domainPath(domainName)}/entries`, {
        method: 'POST',
        body: entry,
      })
    ).entry,

  updateEntry: async (
    domainName: string,
    entry: DomainEntryInput,
    loaded: DomainEntrySummary,
  ): Promise<void> => {
    await request<void>(entryPath(domainName, loaded.id), {
      method: 'PUT',
      body: { ...entry, loaded },
    });
  },

  deleteEntry: async (domainName: string, entryId: string): Promise<void> => {
    await request<void>(entryPath(domainName, entryId), { method: 'DELETE' });
  },

  listAliasTargets: async (): Promise<AliasTarget[]> =>
    (await request<{ aliasTargets: AliasTarget[] }>('/lightsail/domains/alias-targets'))
      .aliasTargets,

  createCertificate: async (input: CreateCertificateInput): Promise<CertificateSummary> =>
    (
      await request<{ certificate: CertificateSummary }>('/lightsail/certificates', {
        method: 'POST',
        body: input,
      })
    ).certificate,

  deleteCertificate: async (name: string): Promise<void> => {
    await request<void>(resourceApiPath('certificates', name), { method: 'DELETE' });
  },
};
