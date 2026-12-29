import type { StatusIndicatorProps } from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';
import { formatDateTime } from '../../utils/format';
import type { CertificateStatus } from './acm-types';

const ACCOUNT_SEGMENT = 4;
const REGION_SEGMENT = 3;

interface StatusDisplay {
  type: StatusIndicatorProps.Type;
  colorOverride?: StatusIndicatorProps.Color;
  text: string;
  /** What the status means, for the popover of the certificate page. */
  explanation: string;
}

const STATUS_DISPLAYS: Record<CertificateStatus, StatusDisplay> = {
  PENDING_VALIDATION: {
    type: 'pending',
    text: 'Pending validation',
    explanation: 'ACM waits for proof that you own every domain name of the certificate.',
  },
  ISSUED: {
    type: 'success',
    text: 'Issued',
    explanation: 'The services that work with ACM can use the certificate.',
  },
  INACTIVE: {
    type: 'stopped',
    text: 'Inactive',
    explanation: 'The certificate is not active, so no service can use it.',
  },
  EXPIRED: {
    type: 'info',
    colorOverride: 'grey',
    text: 'Expired',
    explanation: 'The certificate is past its end date, so clients do not trust it any more.',
  },
  VALIDATION_TIMED_OUT: {
    type: 'error',
    text: 'Validation timed out',
    explanation:
      'ACM did not find the validation records within 72 hours. Delete the certificate and request a new one.',
  },
  REVOKED: {
    type: 'error',
    text: 'Revoked',
    explanation: 'The certificate was revoked before its end date, so clients do not trust it.',
  },
  FAILED: {
    type: 'error',
    text: 'Failed',
    explanation:
      'ACM turned the request down. Delete the certificate and request a new one once the cause is gone.',
  },
};

export function statusDisplay(status: string): StatusDisplay {
  return (
    STATUS_DISPLAYS[status as CertificateStatus] ?? {
      type: 'info',
      text: status || EMPTY_VALUE,
      explanation: '',
    }
  );
}

/** Why ACM turned a request down. The first one is what the emulator answers. */
const FAILURE_REASONS: Readonly<Record<string, string>> = {
  ADDITIONAL_VERIFICATION_REQUIRED:
    'ACM needs more proof for one of the domain names. The emulator answers this for names that nobody can own, such as example.com and names that end in .test or .local, and for names of AWS and other providers. It accepts such a name when its Route 53 has a public hosted zone for it before you send the request.',
  NO_AVAILABLE_CONTACTS: 'ACM found no email address to send the validation email to.',
  DOMAIN_NOT_ALLOWED: 'One of the domain names is on a list of unsafe domains.',
  INVALID_PUBLIC_DOMAIN: 'One of the domain names is not a public domain name.',
  DOMAIN_VALIDATION_DENIED: 'The owner of a domain name refused the request.',
  CAA_ERROR: 'A CAA record of a domain name does not allow Amazon to issue certificates.',
};

export function formatFailureReason(reason: string | null): string {
  if (!reason) return 'ACM gave no reason.';
  return FAILURE_REASONS[reason] ?? `The reason that ACM gave is ${reason}.`;
}

function lookUp(texts: Readonly<Record<string, string>>, value: string | null): string {
  return value ? (texts[value] ?? value) : EMPTY_VALUE;
}

const TYPES = { AMAZON_ISSUED: 'Amazon Issued', IMPORTED: 'Imported', PRIVATE: 'Private' };

export function formatCertificateType(type: string | null): string {
  return lookUp(TYPES, type);
}

const RENEWAL_ELIGIBILITIES = { ELIGIBLE: 'Eligible', INELIGIBLE: 'Ineligible' };

export function formatRenewalEligibility(eligibility: string | null): string {
  return lookUp(RENEWAL_ELIGIBILITIES, eligibility);
}

const KEY_SOURCES = {
  AWS_MANAGED: 'AWS managed',
  CUSTOMER_PROVIDED: 'Customer provided',
  ACME: 'ACME',
};

export function formatKeySource(origin: string | null): string {
  return lookUp(KEY_SOURCES, origin);
}

const EXPORT_OPTIONS = { ENABLED: 'Enabled', DISABLED: 'Disabled' };

export function formatExportOption(option: string | null): string {
  return lookUp(EXPORT_OPTIONS, option);
}

const VALIDATION_METHODS = { DNS: 'DNS', EMAIL: 'Email' };

export function formatValidationMethod(method: string | null): string {
  return lookUp(VALIDATION_METHODS, method);
}

const VALIDATION_STATUSES: Readonly<
  Record<string, { type: StatusIndicatorProps.Type; text: string }>
> = {
  PENDING_AUTO_RENEWAL: { type: 'in-progress', text: 'Pending automatic renewal' },
  PENDING_VALIDATION: { type: 'pending', text: 'Pending validation' },
  SUCCESS: { type: 'success', text: 'Success' },
  FAILED: { type: 'error', text: 'Failed' },
};

export function validationStatusDisplay(status: string): {
  type: StatusIndicatorProps.Type;
  text: string;
} {
  return VALIDATION_STATUSES[status] ?? { type: 'info', text: status };
}

const EC_CURVES: Readonly<Record<string, string>> = {
  prime256v1: 'ECDSA P 256',
  secp384r1: 'ECDSA P 384',
  secp521r1: 'ECDSA P 521',
};
// "RSA-2048" and "EC-prime256v1" in answers, "RSA_2048" in requests
const KEY_ALGORITHM_PATTERN = /^(RSA|EC)[-_](\w+)$/;

export function formatKeyAlgorithm(algorithm: string | null): string {
  if (!algorithm) return EMPTY_VALUE;
  const [, family, size = ''] = KEY_ALGORITHM_PATTERN.exec(algorithm) ?? [];
  if (family === 'RSA') return `RSA ${size}`;
  return EC_CURVES[size] ?? algorithm;
}

const SIGNATURE_ALGORITHM_PATTERN = /^SHA(\d+)WITH(\w+)$/;

/** "SHA256WITHRSA" as the console writes it: "SHA-256 with RSA". */
export function formatSignatureAlgorithm(algorithm: string | null): string {
  if (!algorithm) return EMPTY_VALUE;
  return algorithm.replace(SIGNATURE_ALGORITHM_PATTERN, 'SHA-$1 with $2');
}

/** The ACM console writes the offset without a leading zero: "(UTC+2:00)". */
export function formatAcmDate(isoDate: string | null): string {
  return formatDateTime(isoDate).replace(/\(UTC([+-])0(?=\d:)/, '(UTC$1');
}

export function accountOf(arn: string): string {
  return arn.split(':')[ACCOUNT_SEGMENT] || EMPTY_VALUE;
}

export function regionOf(arn: string): string {
  return arn.split(':')[REGION_SEGMENT] || EMPTY_VALUE;
}
