import {
  type ACMClient,
  AddTagsToCertificateCommand,
  type CertificateDetail,
  type CertificateSummary,
  DeleteCertificateCommand,
  DescribeCertificateCommand,
  type DomainValidation,
  ImportCertificateCommand,
  KeyAlgorithm,
  ListTagsForCertificateCommand,
  paginateListCertificates,
  RemoveTagsFromCertificateCommand,
  RequestCertificateCommand,
  type Tag,
} from '@aws-sdk/client-acm';
import { saveTags, type TagMap, type TagsChange } from '../shared/save-tags.js';

const CERTIFICATE_RESOURCE = 'certificate/';
const PAGE_SIZE = 1000;
/** Without this filter ACM lists only certificates with RSA keys of 1024 and 2048 bits. */
const ALL_KEY_TYPES = Object.values(KeyAlgorithm);

export interface CertificateSummaryDto {
  arn: string;
  id: string;
  domainName: string;
  status: string;
  /** "AMAZON_ISSUED", "IMPORTED" or "PRIVATE". */
  type: string | null;
  isInUse: boolean;
  /** "ELIGIBLE" or "INELIGIBLE". */
  renewalEligibility: string | null;
  /** As ACM answers it, for example "RSA-2048" or "EC-prime256v1". */
  keyAlgorithm: string | null;
  /** ISO 8601. */
  createdAt: string | null;
}

/** The CNAME record that proves the ownership of a domain name. */
export interface ValidationRecordDto {
  name: string;
  type: string;
  value: string;
}

export interface DomainValidationDto {
  domainName: string;
  /** "PENDING_VALIDATION", "SUCCESS" or "FAILED". */
  status: string | null;
  /** Set once ACM has started to renew the certificate. */
  renewalStatus: string | null;
  /** Null until ACM has made the record. */
  record: ValidationRecordDto | null;
}

export interface CertificateDetailDto {
  arn: string;
  id: string;
  domainName: string;
  alternativeNames: string[];
  status: string;
  /** Why the request failed, for example "ADDITIONAL_VERIFICATION_REQUIRED". */
  failureReason: string | null;
  type: string | null;
  renewalEligibility: string | null;
  /** Who made the key pair: "AWS_MANAGED", "CUSTOMER_PROVIDED" or "ACME". */
  keyPairOrigin: string | null;
  keyAlgorithm: string | null;
  signatureAlgorithm: string | null;
  serialNumber: string | null;
  /** "ENABLED" or "DISABLED". */
  exportOption: string | null;
  /** "DNS" or "EMAIL"; null for an imported certificate. */
  validationMethod: string | null;
  /** ISO 8601, as every date here. */
  createdAt: string | null;
  issuedAt: string | null;
  importedAt: string | null;
  notBefore: string | null;
  notAfter: string | null;
  /** Empty for an imported certificate. */
  domainValidations: DomainValidationDto[];
  /** The ARNs of the resources that use the certificate. */
  inUseBy: string[];
  tags: TagMap;
}

export interface CertificateRef {
  arn: string;
  id: string;
}

export interface RequestCertificateInput {
  /** The first one is the common name. */
  domainNames: string[];
  keyAlgorithm: 'RSA_2048' | 'EC_prime256v1' | 'EC_secp384r1';
  allowsExport: boolean;
  tags?: TagMap;
}

export interface CertificateMaterial {
  /** PEM texts re-encoded by shared/pem.ts, never the text the user typed. */
  certificateBody: string;
  privateKey: string;
  certificateChain?: string;
}

export interface ImportCertificateInput extends CertificateMaterial {
  tags?: TagMap;
}

export interface AcmServiceOptions {
  getClient: () => ACMClient;
  getAccountId: () => Promise<string>;
  region: string;
}

function toIso(date: Date | undefined): string | null {
  return date?.toISOString() ?? null;
}

function toCertificateId(arn: string): string {
  return arn.slice(arn.indexOf(CERTIFICATE_RESOURCE) + CERTIFICATE_RESOURCE.length);
}

function toRef(arn: string | undefined): CertificateRef {
  return { arn: arn ?? '', id: toCertificateId(arn ?? '') };
}

function toTagList(tags: TagMap | undefined): Tag[] | undefined {
  const entries = Object.entries(tags ?? {});
  return entries.length > 0 ? entries.map(([Key, Value]) => ({ Key, Value })) : undefined;
}

function toTagMap(tags: Tag[] | undefined): TagMap {
  return Object.fromEntries((tags ?? []).map((tag) => [tag.Key ?? '', tag.Value ?? '']));
}

export function toCertificateSummary(summary: CertificateSummary): CertificateSummaryDto {
  return {
    ...toRef(summary.CertificateArn),
    domainName: summary.DomainName ?? '',
    status: summary.Status ?? '',
    type: summary.Type ?? null,
    isInUse: summary.InUse ?? false,
    renewalEligibility: summary.RenewalEligibility ?? null,
    keyAlgorithm: summary.KeyAlgorithm ?? null,
    createdAt: toIso(summary.CreatedAt),
  };
}

/** ACM lists by ARN, which says nothing. The ARN settles the order of the same second. */
function compareNewestFirst(left: CertificateSummaryDto, right: CertificateSummaryDto): number {
  return (
    (right.createdAt ?? '').localeCompare(left.createdAt ?? '') || left.arn.localeCompare(right.arn)
  );
}

function toDomainValidation(
  validation: DomainValidation,
  renewal: DomainValidation | undefined,
): DomainValidationDto {
  const { ResourceRecord: record } = validation;
  return {
    domainName: validation.DomainName ?? '',
    status: validation.ValidationStatus ?? null,
    renewalStatus: renewal?.ValidationStatus ?? null,
    record: record
      ? { name: record.Name ?? '', type: record.Type ?? '', value: record.Value ?? '' }
      : null,
  };
}

export function toCertificateDetail(
  certificate: CertificateDetail,
  tags: TagMap,
): CertificateDetailDto {
  // An imported certificate names its domain here too, but nothing about it is validated
  const validations = (certificate.DomainValidationOptions ?? []).filter(
    (validation) => validation.ValidationMethod !== undefined,
  );
  const renewals = certificate.RenewalSummary?.DomainValidationOptions ?? [];
  return {
    ...toRef(certificate.CertificateArn),
    domainName: certificate.DomainName ?? '',
    alternativeNames: certificate.SubjectAlternativeNames ?? [],
    status: certificate.Status ?? '',
    failureReason: certificate.FailureReason ?? null,
    type: certificate.Type ?? null,
    renewalEligibility: certificate.RenewalEligibility ?? null,
    keyPairOrigin: certificate.CertificateKeyPairOrigin ?? null,
    keyAlgorithm: certificate.KeyAlgorithm ?? null,
    signatureAlgorithm: certificate.SignatureAlgorithm ?? null,
    serialNumber: certificate.Serial ?? null,
    exportOption: certificate.Options?.Export ?? null,
    validationMethod: validations[0]?.ValidationMethod ?? null,
    createdAt: toIso(certificate.CreatedAt),
    issuedAt: toIso(certificate.IssuedAt),
    importedAt: toIso(certificate.ImportedAt),
    notBefore: toIso(certificate.NotBefore),
    notAfter: toIso(certificate.NotAfter),
    domainValidations: validations.map((validation) =>
      toDomainValidation(
        validation,
        renewals.find((renewal) => renewal.DomainName === validation.DomainName),
      ),
    ),
    inUseBy: certificate.InUseBy ?? [],
    tags,
  };
}

function toImportFields(material: CertificateMaterial) {
  const encoder = new TextEncoder();
  return {
    Certificate: encoder.encode(material.certificateBody),
    PrivateKey: encoder.encode(material.privateKey),
    CertificateChain: material.certificateChain
      ? encoder.encode(material.certificateChain)
      : undefined,
  };
}

export function createAcmService({ getClient, getAccountId, region }: AcmServiceOptions) {
  /** The pages know a certificate by its ID, as the console's addresses do; ACM wants the ARN. */
  async function toArn(certificateId: string): Promise<string> {
    return `arn:aws:acm:${region}:${await getAccountId()}:${CERTIFICATE_RESOURCE}${certificateId}`;
  }

  async function listCertificates(): Promise<CertificateSummaryDto[]> {
    const certificates: CertificateSummaryDto[] = [];
    const pages = paginateListCertificates(
      { client: getClient(), pageSize: PAGE_SIZE },
      { Includes: { keyTypes: ALL_KEY_TYPES } },
    );
    for await (const page of pages) {
      certificates.push(...(page.CertificateSummaryList ?? []).map(toCertificateSummary));
    }
    return certificates.sort(compareNewestFirst);
  }

  async function countCertificates(): Promise<number> {
    return (await listCertificates()).length;
  }

  async function readTags(arn: string): Promise<TagMap> {
    const { Tags } = await getClient().send(
      new ListTagsForCertificateCommand({ CertificateArn: arn }),
    );
    return toTagMap(Tags);
  }

  async function getCertificate(certificateId: string): Promise<CertificateDetailDto> {
    const arn = await toArn(certificateId);
    const [{ Certificate: certificate }, tags] = await Promise.all([
      getClient().send(new DescribeCertificateCommand({ CertificateArn: arn })),
      readTags(arn),
    ]);
    return toCertificateDetail(certificate ?? {}, tags);
  }

  /** Only with DNS validation: ACM's emails would go nowhere. */
  async function requestCertificate(input: RequestCertificateInput): Promise<CertificateRef> {
    const [commonName, ...additionalNames] = input.domainNames;
    const { CertificateArn } = await getClient().send(
      new RequestCertificateCommand({
        DomainName: commonName,
        SubjectAlternativeNames: additionalNames.length > 0 ? additionalNames : undefined,
        ValidationMethod: 'DNS',
        KeyAlgorithm: input.keyAlgorithm,
        Options: { Export: input.allowsExport ? 'ENABLED' : 'DISABLED' },
        Tags: toTagList(input.tags),
      }),
    );
    return toRef(CertificateArn);
  }

  async function importCertificate(input: ImportCertificateInput): Promise<CertificateRef> {
    const { CertificateArn } = await getClient().send(
      new ImportCertificateCommand({ ...toImportFields(input), Tags: toTagList(input.tags) }),
    );
    return toRef(CertificateArn);
  }

  /** Replaces the certificate behind an ARN, so what uses it gets the new one. Its tags stay. */
  async function reimportCertificate(
    certificateId: string,
    material: CertificateMaterial,
  ): Promise<void> {
    await getClient().send(
      new ImportCertificateCommand({
        CertificateArn: await toArn(certificateId),
        ...toImportFields(material),
      }),
    );
  }

  async function deleteCertificate(certificateId: string): Promise<void> {
    await getClient().send(
      new DeleteCertificateCommand({ CertificateArn: await toArn(certificateId) }),
    );
  }

  async function setTags(certificateId: string, change: TagsChange): Promise<void> {
    const arn = await toArn(certificateId);
    await saveTags(await readTags(arn), change, {
      remove: (keys) =>
        getClient().send(
          new RemoveTagsFromCertificateCommand({
            CertificateArn: arn,
            Tags: keys.map((Key) => ({ Key })),
          }),
        ),
      set: (tags) =>
        getClient().send(
          new AddTagsToCertificateCommand({ CertificateArn: arn, Tags: toTagList(tags) }),
        ),
    });
  }

  return {
    listCertificates,
    countCertificates,
    getCertificate,
    requestCertificate,
    importCertificate,
    reimportCertificate,
    deleteCertificate,
    setTags,
  };
}

export type AcmService = ReturnType<typeof createAcmService>;
