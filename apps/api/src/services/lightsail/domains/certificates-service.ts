import {
  type Certificate,
  type CertificateSummary as SdkCertificateSummary,
  CreateCertificateCommand,
  DeleteCertificateCommand,
  GetCertificatesCommand,
} from '@aws-sdk/client-lightsail';
import type { LightsailContext } from '../lightsail-context.js';
import {
  type LightsailTag,
  type LightsailTagInput,
  toIso,
  toSdkTags,
  toTags,
} from '../lightsail-mappers.js';

export interface DomainValidationRecord {
  domainName: string | null;
  /**
   * The CNAME record to create: name, type and value. The emulator answers none for these
   * certificates (only the domain and its status), so all three are null there.
   */
  recordName: string | null;
  recordType: string | null;
  recordValue: string | null;
  validationStatus: string | null;
}

/**
 * A Lightsail certificate (distributions and container services use these; load balancer
 * certificates are a separate API). Within a second of the request the emulator issues it when DNS
 * zones in the account cover all its domains, and fails it otherwise.
 */
export interface CertificateSummary {
  name: string;
  arn: string | null;
  domainName: string | null;
  subjectAlternativeNames: string[];
  /** PENDING_VALIDATION, ISSUED, INACTIVE, EXPIRED, VALIDATION_TIMED_OUT, REVOKED, FAILED. */
  status: string;
  inUseResourceCount: number;
  createdAt: string | null;
  issuedAt: string | null;
  notAfter: string | null;
  domainValidationRecords: DomainValidationRecord[];
  tags: LightsailTag[];
}

function toValidationRecord(
  record: NonNullable<Certificate['domainValidationRecords']>[number],
): DomainValidationRecord {
  return {
    domainName: record.domainName ?? null,
    recordName: record.resourceRecord?.name ?? null,
    recordType: record.resourceRecord?.type ?? null,
    recordValue: record.resourceRecord?.value ?? null,
    validationStatus: record.validationStatus ?? null,
  };
}

export function toCertificateSummary(summary: SdkCertificateSummary): CertificateSummary {
  const detail: Certificate = summary.certificateDetail ?? {};
  return {
    name: summary.certificateName ?? detail.name ?? '',
    arn: summary.certificateArn ?? detail.arn ?? null,
    domainName: summary.domainName ?? detail.domainName ?? null,
    subjectAlternativeNames: detail.subjectAlternativeNames ?? [],
    status: detail.status ?? 'unknown',
    inUseResourceCount: detail.inUseResourceCount ?? 0,
    createdAt: toIso(detail.createdAt),
    issuedAt: toIso(detail.issuedAt),
    notAfter: toIso(detail.notAfter),
    domainValidationRecords: (detail.domainValidationRecords ?? []).map(toValidationRecord),
    tags: toTags(summary.tags ?? detail.tags),
  };
}

export async function listCertificates(context: LightsailContext): Promise<CertificateSummary[]> {
  const output = await context
    .lightsail()
    .send(new GetCertificatesCommand({ includeCertificateDetails: true }));
  return (output.certificates ?? []).map(toCertificateSummary);
}

export interface CreateCertificateInput {
  certificateName: string;
  domainName: string;
  /** Up to 9 more domains the certificate covers. */
  subjectAlternativeNames: readonly string[];
  tags: readonly LightsailTagInput[];
}

/** The certificate starts PENDING_VALIDATION; the emulator issues it about half a second later. */
export async function createCertificate(
  context: LightsailContext,
  input: CreateCertificateInput,
): Promise<CertificateSummary> {
  const output = await context.lightsail().send(
    new CreateCertificateCommand({
      certificateName: input.certificateName,
      domainName: input.domainName,
      subjectAlternativeNames:
        input.subjectAlternativeNames.length > 0 ? [...input.subjectAlternativeNames] : undefined,
      tags: toSdkTags(input.tags),
    }),
  );
  return toCertificateSummary(
    output.certificate ?? { certificateName: input.certificateName, domainName: input.domainName },
  );
}

export async function deleteCertificate(context: LightsailContext, name: string): Promise<void> {
  await context.lightsail().send(new DeleteCertificateCommand({ certificateName: name }));
}
