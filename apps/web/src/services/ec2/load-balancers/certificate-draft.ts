import { ApiError } from '../../../api/client';
import { fieldErrorOf } from '../../../api/field-error';
import { certificateChainError, certificateError, privateKeyError } from '../../../components/pem';
import type { CertificateInput } from './load-balancer-types';

/** The shared message speaks of a file, and this key is typed in. */
const PRIVATE_KEY_MESSAGE =
  'Enter one unencrypted PEM private key, from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----.';

export type CertificateSource = 'acm' | 'import';

export interface CertificateDraft {
  source: CertificateSource;
  certificateArn: string | null;
  privateKey: string;
  certificateBody: string;
  certificateChain: string;
}

export type CertificateErrors = Partial<
  Record<'certificateArn' | 'privateKey' | 'certificateBody' | 'certificateChain', string>
>;

export function emptyCertificateDraft(certificateArn: string | null = null): CertificateDraft {
  return {
    source: 'acm',
    certificateArn,
    privateKey: '',
    certificateBody: '',
    certificateChain: '',
  };
}

export function validateCertificate(draft: CertificateDraft): CertificateErrors {
  if (draft.source === 'acm') {
    return draft.certificateArn ? {} : { certificateArn: 'Choose a certificate.' };
  }
  return {
    privateKey: privateKeyError(draft.privateKey) && PRIVATE_KEY_MESSAGE,
    certificateBody: certificateError(draft.certificateBody),
    certificateChain: draft.certificateChain.trim()
      ? certificateChainError(draft.certificateChain)
      : undefined,
  };
}

export function toCertificateInput(draft: CertificateDraft): CertificateInput {
  if (draft.source === 'acm') return { certificateArn: draft.certificateArn ?? undefined };
  return {
    importedCertificate: {
      privateKey: draft.privateKey,
      certificateBody: draft.certificateBody,
      certificateChain: draft.certificateChain.trim() ? draft.certificateChain : undefined,
    },
  };
}

/** What the API found when it parsed the certificate, once the form has sent it. */
const IMPORTED_CERTIFICATE_ISSUE = /(?:^|[ .])importedCertificate\.\w+: /;

const LISTED_CERTIFICATE_CODE = 'DuplicateListenerCertificate';

/** Whether the message belongs at one of the certificate fields. */
export function isCertificateRefused(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    (error.code === LISTED_CERTIFICATE_CODE || IMPORTED_CERTIFICATE_ISSUE.test(error.message))
  );
}

/**
 * The messages of the API for the certificate fields, as long as the form still holds the
 * certificate that it sent. The path leads to the listener in the request.
 */
export function refusedCertificateErrors(
  error: ApiError | null,
  sent: CertificateInput | undefined,
  draft: CertificateDraft,
  path = '',
): CertificateErrors {
  const { certificateArn, importedCertificate } = toCertificateInput(draft);
  if (error?.code === LISTED_CERTIFICATE_CODE) {
    return sent?.certificateArn === certificateArn ? { certificateArn: error.message } : {};
  }
  const isUnchanged =
    JSON.stringify(sent?.importedCertificate) === JSON.stringify(importedCertificate);
  if (!importedCertificate || !isUnchanged || !isCertificateRefused(error)) return {};
  const messageOf = (field: string) => fieldErrorOf(error, `${path}importedCertificate.${field}`);
  return {
    privateKey: messageOf('privateKey'),
    certificateBody: messageOf('certificateBody'),
    certificateChain: messageOf('certificateChain'),
  };
}

/** The errors of a listener with those of its refused certificate. */
export function withCertificateErrors<Errors extends { certificate?: CertificateErrors }>(
  errors: Errors,
  refused: CertificateErrors,
): Errors {
  return { ...errors, certificate: { ...errors.certificate, ...refused } };
}
