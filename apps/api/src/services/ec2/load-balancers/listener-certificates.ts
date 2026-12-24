import {
  type ACMClient,
  DeleteCertificateCommand,
  ImportCertificateCommand,
} from '@aws-sdk/client-acm';

export interface ImportedCertificate {
  /** PEM texts re-encoded by shared/pem.ts, never the text the user typed. */
  privateKey: string;
  certificateBody: string;
  certificateChain?: string;
}

export interface CertificateSource {
  certificateArn?: string;
  importedCertificate?: ImportedCertificate;
}

/**
 * Runs a request that needs a certificate. One that comes with the request is imported into ACM
 * first, and deleted again when the request fails, so a refused listener leaves nothing behind.
 */
export async function withCertificate<Result>(
  acm: ACMClient,
  source: CertificateSource,
  use: (certificateArn: string | undefined) => Promise<Result>,
): Promise<Result> {
  const { importedCertificate } = source;
  if (!importedCertificate) return use(source.certificateArn);
  const encoder = new TextEncoder();
  const { CertificateArn: certificateArn } = await acm.send(
    new ImportCertificateCommand({
      PrivateKey: encoder.encode(importedCertificate.privateKey),
      Certificate: encoder.encode(importedCertificate.certificateBody),
      CertificateChain: importedCertificate.certificateChain
        ? encoder.encode(importedCertificate.certificateChain)
        : undefined,
    }),
  );
  try {
    return await use(certificateArn);
  } catch (error) {
    // The first error tells the user what went wrong, not a failed cleanup
    await acm
      .send(new DeleteCertificateCommand({ CertificateArn: certificateArn }))
      .catch(() => undefined);
    throw error;
  }
}
