import {
  type Certificate,
  DescribeCertificatesCommand,
  ModifyCertificatesCommand,
  ModifyDBInstanceCommand,
} from '@aws-sdk/client-rds';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';

export interface CertificateDto {
  id: string;
  arn: string;
  type: string | null;
  thumbprint: string | null;
  validFrom: string | null;
  validTill: string | null;
  /** Whether ModifyCertificates made this CA the default for new DB instances. */
  customerOverride: boolean;
  customerOverrideValidTill: string | null;
  isDefaultForNewLaunches: boolean;
}

export function toCertificateDto(
  certificate: Certificate,
  defaultId: string | undefined,
): CertificateDto {
  const id = certificate.CertificateIdentifier ?? '';
  return {
    id,
    arn: certificate.CertificateArn ?? '',
    type: certificate.CertificateType ?? null,
    thumbprint: certificate.Thumbprint ?? null,
    validFrom: toIsoString(certificate.ValidFrom),
    validTill: toIsoString(certificate.ValidTill),
    customerOverride: certificate.CustomerOverride ?? false,
    customerOverrideValidTill: toIsoString(certificate.CustomerOverrideValidTill),
    isDefaultForNewLaunches: id !== '' && id === defaultId,
  };
}

/** The certificate authorities, the default for new DB instances marked. */
export async function listCertificates(context: RdsContext): Promise<CertificateDto[]> {
  // Three CAs on this release; DescribeCertificates is not paged by the emulator
  const result = await context.rds().send(new DescribeCertificatesCommand({}));
  return (result.Certificates ?? []).map((certificate) =>
    toCertificateDto(certificate, result.DefaultCertificateForNewLaunches),
  );
}

/** Overrides the system default CA for new DB instances (CertificateNotFoundFault: 404). */
export async function setDefaultCertificate(
  context: RdsContext,
  certificateId: string,
): Promise<void> {
  await context.rds().send(new ModifyCertificatesCommand({ CertificateIdentifier: certificateId }));
}

/** New DB instances get the system default CA again. */
export async function removeDefaultCertificateOverride(context: RdsContext): Promise<void> {
  await context.rds().send(new ModifyCertificatesCommand({ RemoveCustomerOverride: true }));
}

/**
 * Rotates a DB instance's CA. Without applyImmediately the emulator keeps it in
 * PendingModifiedValues; no maintenance window ever applies it.
 */
export async function rotateInstanceCertificate(
  context: RdsContext,
  instanceId: string,
  certificateId: string,
  applyImmediately: boolean,
): Promise<void> {
  await context.rds().send(
    new ModifyDBInstanceCommand({
      DBInstanceIdentifier: instanceId,
      CACertificateIdentifier: certificateId,
      ApplyImmediately: applyImmediately,
    }),
  );
}
