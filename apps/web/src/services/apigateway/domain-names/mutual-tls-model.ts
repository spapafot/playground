import { ApiError } from '../../../api/client';
import type { DomainNameSummary, MutualTlsInput } from './domain-names-types';

const MAX_TRUSTSTORE_VERSION_LENGTH = 1024;
const TRUSTSTORE_URI_PATTERN = /^s3:\/\/[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]\/\S+$/;
/** The API's code for a truststore it would not use: a missing object or not PEM certificates. */
const INVALID_TRUSTSTORE = 'InvalidTruststore';

export interface MutualTlsFormValues {
  enabled: boolean;
  truststoreUri: string;
  truststoreVersion: string;
  ownershipVerificationCertificateArn: string | null;
}

export interface MutualTlsFormErrors {
  truststoreUri?: string;
  truststoreVersion?: string;
  ownershipVerificationCertificateArn?: string;
}

/** The domain's current settings, or mutual TLS off for a new domain name. */
export function mutualTlsValuesOf(domain?: DomainNameSummary): MutualTlsFormValues {
  return {
    enabled: domain?.mutualTls != null,
    truststoreUri: domain?.mutualTls?.truststoreUri ?? '',
    truststoreVersion: domain?.mutualTls?.truststoreVersion ?? '',
    ownershipVerificationCertificateArn: domain?.ownershipVerificationCertificateArn ?? null,
  };
}

export function validateMutualTls(values: MutualTlsFormValues): MutualTlsFormErrors {
  if (!values.enabled) return {};
  const errors: MutualTlsFormErrors = {};
  const truststoreUri = values.truststoreUri.trim();
  if (truststoreUri === '') {
    errors.truststoreUri = 'Enter the S3 URI of the truststore.';
  } else if (!TRUSTSTORE_URI_PATTERN.test(truststoreUri)) {
    errors.truststoreUri = 'Enter an S3 URI such as s3://bucket-name/truststore.pem.';
  }
  if (values.truststoreVersion.trim().length > MAX_TRUSTSTORE_VERSION_LENGTH) {
    errors.truststoreVersion = `Use at most ${MAX_TRUSTSTORE_VERSION_LENGTH} characters.`;
  }
  if (!values.ownershipVerificationCertificateArn) {
    errors.ownershipVerificationCertificateArn = 'Choose an ownership verification certificate.';
  }
  return errors;
}

export function hasMutualTlsErrors(errors: MutualTlsFormErrors): boolean {
  return Object.values(errors).some((message) => message !== undefined);
}

/** What create and update send: no settings, or the truststore and the ownership certificate. */
export function toMutualTlsInput(values: MutualTlsFormValues): {
  mutualTls: MutualTlsInput | null;
  ownershipVerificationCertificateArn?: string;
} {
  if (!values.enabled) return { mutualTls: null };
  const truststoreVersion = values.truststoreVersion.trim();
  return {
    mutualTls: {
      truststoreUri: values.truststoreUri.trim(),
      ...(truststoreVersion ? { truststoreVersion } : {}),
    },
    ownershipVerificationCertificateArn: values.ownershipVerificationCertificateArn ?? undefined,
  };
}

/** The message of a refused truststore, which the form shows on the Truststore URI field. */
export function truststoreErrorOf(error: unknown): string | undefined {
  return error instanceof ApiError && error.code === INVALID_TRUSTSTORE ? error.message : undefined;
}
