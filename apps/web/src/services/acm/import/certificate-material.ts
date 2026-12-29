import type { ApiError } from '../../../api/client';
import { fieldErrorOf } from '../../../api/field-error';
import { certificateChainError, certificateError, privateKeyError } from '../../../components/pem';
import type { CertificateMaterial } from '../acm-types';

/** The shared message speaks of a file, and this key is typed in. */
const PRIVATE_KEY_MESSAGE =
  'Enter one unencrypted PEM private key, from -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----.';

export interface MaterialDraft {
  certificateBody: string;
  privateKey: string;
  certificateChain: string;
}

export type MaterialErrors = Partial<Record<keyof MaterialDraft, string>>;

export const EMPTY_MATERIAL: MaterialDraft = {
  certificateBody: '',
  privateKey: '',
  certificateChain: '',
};

export function validateMaterial(draft: MaterialDraft): MaterialErrors {
  return {
    certificateBody: certificateError(draft.certificateBody),
    privateKey: privateKeyError(draft.privateKey) && PRIVATE_KEY_MESSAGE,
    certificateChain: draft.certificateChain.trim()
      ? certificateChainError(draft.certificateChain)
      : undefined,
  };
}

export function hasMaterialErrors(errors: MaterialErrors): boolean {
  return Object.values(errors).some(Boolean);
}

export function toMaterial(draft: MaterialDraft): CertificateMaterial {
  return {
    certificateBody: draft.certificateBody,
    privateKey: draft.privateKey,
    certificateChain: draft.certificateChain.trim() ? draft.certificateChain : undefined,
  };
}

/** What the API found when it parsed the texts, which the check of the form can't see. */
export function refusedMaterialErrors(error: ApiError | null): MaterialErrors {
  return {
    certificateBody: fieldErrorOf(error, 'certificateBody'),
    privateKey: fieldErrorOf(error, 'privateKey'),
    certificateChain: fieldErrorOf(error, 'certificateChain'),
  };
}
