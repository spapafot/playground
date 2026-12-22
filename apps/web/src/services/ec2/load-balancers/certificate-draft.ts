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
