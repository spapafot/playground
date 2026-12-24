import { request } from '../api/client';

/** An ACM certificate offered by the forms of the services that serve TLS. */
export interface CertificateOption {
  arn: string;
  domainName: string;
  status: string | null;
}

export const certificateOptionsQueryKey = ['acm', 'certificate-options'] as const;

/** The account's ACM certificates of every status, by domain name. */
export async function listCertificateOptions(): Promise<CertificateOption[]> {
  const { certificates } = await request<{ certificates: CertificateOption[] }>(
    '/apigateway/domain-names/certificates',
  );
  return certificates;
}
