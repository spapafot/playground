import { request } from '../../api/client';
import type {
  CertificateDetail,
  CertificateDomain,
  CertificateMaterial,
  CertificateRef,
  CertificateSummary,
  ImportCertificateInput,
  RequestCertificateInput,
  TagsInput,
} from './acm-types';

const CERTIFICATES_PATH = '/acm/certificates';

function certificatePath(certificateId: string, suffix = ''): string {
  return `${CERTIFICATES_PATH}/${encodeURIComponent(certificateId)}${suffix}`;
}

export const acmApi = {
  listCertificates: async (): Promise<CertificateSummary[]> =>
    (await request<{ certificates: CertificateSummary[] }>(CERTIFICATES_PATH)).certificates,

  getCertificate: async (certificateId: string): Promise<CertificateDetail> =>
    (await request<{ certificate: CertificateDetail }>(certificatePath(certificateId))).certificate,

  requestCertificate: async (input: RequestCertificateInput): Promise<CertificateRef> =>
    (
      await request<{ certificate: CertificateRef }>(CERTIFICATES_PATH, {
        method: 'POST',
        body: input,
      })
    ).certificate,

  importCertificate: async (input: ImportCertificateInput): Promise<CertificateRef> =>
    (
      await request<{ certificate: CertificateRef }>(`${CERTIFICATES_PATH}/import`, {
        method: 'POST',
        body: input,
      })
    ).certificate,

  reimportCertificate: (certificateId: string, input: CertificateMaterial): Promise<void> =>
    request<void>(certificatePath(certificateId, '/import'), { method: 'PUT', body: input }),

  setTags: (certificateId: string, input: TagsInput): Promise<void> =>
    request<void>(certificatePath(certificateId, '/tags'), { method: 'PUT', body: input }),

  listDomains: async (certificateId: string): Promise<CertificateDomain[]> =>
    (await request<{ domains: CertificateDomain[] }>(certificatePath(certificateId, '/domains')))
      .domains,

  createDnsRecords: async (
    certificateId: string,
    domainNames: readonly string[],
  ): Promise<CertificateDomain['hostedZones']> =>
    (
      await request<{ hostedZones: CertificateDomain['hostedZones'] }>(
        certificatePath(certificateId, '/dns-records'),
        { method: 'POST', body: { domainNames } },
      )
    ).hostedZones,

  deleteCertificate: (certificateId: string): Promise<void> =>
    request<void>(certificatePath(certificateId), { method: 'DELETE' }),
};
