export type CertificateStatus =
  | 'PENDING_VALIDATION'
  | 'ISSUED'
  | 'INACTIVE'
  | 'EXPIRED'
  | 'VALIDATION_TIMED_OUT'
  | 'REVOKED'
  | 'FAILED';

export type CertificateType = 'IMPORTED' | 'AMAZON_ISSUED' | 'PRIVATE';

export interface CertificateSummary {
  arn: string;
  id: string;
  domainName: string;
  status: CertificateStatus;
  type: CertificateType | null;
  isInUse: boolean;
  renewalEligibility: string | null;
  keyAlgorithm: string | null;
  createdAt: string | null;
}

/** The CNAME record that proves the ownership of a domain name. */
export interface ValidationRecord {
  name: string;
  type: string;
  value: string;
}

export interface DomainValidation {
  domainName: string;
  status: string | null;
  /** Set once ACM has started to renew the certificate. */
  renewalStatus: string | null;
  /** Null until ACM has made the record. */
  record: ValidationRecord | null;
}

export interface PublicZone {
  id: string;
  name: string;
}

/** Where ACM looks for the record of one domain. */
export interface CertificateDomain {
  domainName: string;
  /** The public hosted zones that ACM asks. */
  hostedZones: PublicZone[];
  /** The more specific public hosted zones of the domain, to which no NS record leads. */
  unaskedZones: PublicZone[];
}

export interface CertificateDetail {
  arn: string;
  id: string;
  domainName: string;
  alternativeNames: string[];
  status: CertificateStatus;
  failureReason: string | null;
  type: CertificateType | null;
  renewalEligibility: string | null;
  keyPairOrigin: string | null;
  keyAlgorithm: string | null;
  signatureAlgorithm: string | null;
  serialNumber: string | null;
  exportOption: string | null;
  /** Null for an imported certificate. */
  validationMethod: string | null;
  createdAt: string | null;
  issuedAt: string | null;
  importedAt: string | null;
  notBefore: string | null;
  notAfter: string | null;
  /** Empty for an imported certificate. */
  domainValidations: DomainValidation[];
  /** The ARNs of the resources that use the certificate. */
  inUseBy: string[];
  tags: Record<string, string>;
}

export interface CertificateRef {
  arn: string;
  id: string;
}

export type RequestKeyAlgorithm = 'RSA_2048' | 'EC_prime256v1' | 'EC_secp384r1';

export interface RequestCertificateInput {
  /** The first one is the common name. */
  domainNames: string[];
  keyAlgorithm: RequestKeyAlgorithm;
  allowsExport: boolean;
  tags: Record<string, string>;
}

/** Holds a private key: never keep it longer than the form is open. */
export interface CertificateMaterial {
  certificateBody: string;
  privateKey: string;
  certificateChain?: string;
}

export interface ImportCertificateInput extends CertificateMaterial {
  tags: Record<string, string>;
}

export interface TagsInput {
  tags: Record<string, string>;
  /** The tags the form was opened with: only what differs from them is saved. */
  loaded: Record<string, string>;
}
