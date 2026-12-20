import { request } from '../../../api/client';
import type {
  AcmCertificate,
  ApiMapping,
  ApiMappingInput,
  CreateDomainNameInput,
  DomainKind,
  DomainNameDetail,
  DomainNameSummary,
  UpdateDomainNameInput,
} from './domain-names-types';

const DOMAIN_NAMES_PATH = '/apigateway/domain-names';

function domainPath(kind: DomainKind, domainKey: string): string {
  return `${DOMAIN_NAMES_PATH}/${kind}/${encodeURIComponent(domainKey)}`;
}

function mappingPath(kind: DomainKind, domainKey: string, mappingId: string): string {
  return `${domainPath(kind, domainKey)}/mappings/${encodeURIComponent(mappingId)}`;
}

export const domainNamesApi = {
  list: async (): Promise<DomainNameSummary[]> =>
    (await request<{ domainNames: DomainNameSummary[] }>(DOMAIN_NAMES_PATH)).domainNames,
  listCertificates: async (): Promise<AcmCertificate[]> =>
    (await request<{ certificates: AcmCertificate[] }>(`${DOMAIN_NAMES_PATH}/certificates`))
      .certificates,
  get: async (kind: DomainKind, domainKey: string): Promise<DomainNameDetail> =>
    (await request<{ domainName: DomainNameDetail }>(domainPath(kind, domainKey))).domainName,
  create: async (input: CreateDomainNameInput): Promise<DomainNameSummary> =>
    (
      await request<{ domainName: DomainNameSummary }>(DOMAIN_NAMES_PATH, {
        method: 'POST',
        body: input,
      })
    ).domainName,
  /** Private REST domain names only. */
  setPolicy: async (domainKey: string, policy: string): Promise<DomainNameDetail> =>
    (
      await request<{ domainName: DomainNameDetail }>(`${domainPath('rest', domainKey)}/policy`, {
        method: 'PUT',
        body: { policy },
      })
    ).domainName,
  update: async (
    kind: DomainKind,
    domainKey: string,
    input: UpdateDomainNameInput,
  ): Promise<DomainNameDetail> =>
    (
      await request<{ domainName: DomainNameDetail }>(domainPath(kind, domainKey), {
        method: 'PUT',
        body: input,
      })
    ).domainName,
  remove: (kind: DomainKind, domainKey: string): Promise<void> =>
    request<void>(domainPath(kind, domainKey), { method: 'DELETE' }),
  setTags: (kind: DomainKind, domainKey: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${domainPath(kind, domainKey)}/tags`, { method: 'PUT', body: { tags } }),
  createMapping: async (
    kind: DomainKind,
    domainKey: string,
    input: ApiMappingInput,
  ): Promise<ApiMapping[]> =>
    (
      await request<{ mappings: ApiMapping[] }>(`${domainPath(kind, domainKey)}/mappings`, {
        method: 'POST',
        body: input,
      })
    ).mappings,
  updateMapping: async (
    kind: DomainKind,
    domainKey: string,
    mappingId: string,
    input: ApiMappingInput,
  ): Promise<ApiMapping[]> =>
    (
      await request<{ mappings: ApiMapping[] }>(mappingPath(kind, domainKey, mappingId), {
        method: 'PUT',
        body: input,
      })
    ).mappings,
  removeMapping: (kind: DomainKind, domainKey: string, mappingId: string): Promise<void> =>
    request<void>(mappingPath(kind, domainKey, mappingId), { method: 'DELETE' }),
};
