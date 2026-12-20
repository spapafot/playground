import type {
  BasePathMapping,
  DomainName as RestDomainNameShape,
} from '@aws-sdk/client-api-gateway';
import type {
  ApiMapping as HttpApiMappingShape,
  DomainName as HttpDomainNameShape,
} from '@aws-sdk/client-apigatewayv2';

/** HTTP and WebSocket APIs share domain names (API Gateway v2); REST APIs have their own. */
export type DomainKind = 'http' | 'rest';

/** API Gateway shows a REST mapping without a base path as "(none)". */
export const ROOT_BASE_PATH = '(none)';
/** Private REST domain names are addressed by name and ID, joined like their ARN. */
const DOMAIN_ID_SEPARATOR = '+';

/** Clients must present a certificate that a certificate authority in the truststore signed. */
export interface MutualTlsSettings {
  /** An S3 object of PEM certificates, such as s3://bucket-name/truststore.pem. */
  truststoreUri: string;
  truststoreVersion: string | null;
}

export interface DomainNameSummary {
  kind: DomainKind;
  /** How Playground addresses the domain: its name, or name+ID for a private REST domain. */
  key: string;
  domainName: string;
  domainNameId: string | null;
  arn: string | null;
  endpointType: string;
  status: string | null;
  /** Where the emulator serves the domain, as host:port. */
  apiGatewayDomainName: string | null;
  hostedZoneId: string | null;
  securityPolicy: string | null;
  certificateArn: string | null;
  mutualTls: MutualTlsSettings | null;
  /** Proves ownership of the domain when it uses mutual TLS with an imported certificate. */
  ownershipVerificationCertificateArn: string | null;
}

export interface ApiMapping {
  /** The v2 mapping ID, or the REST base path ("(none)" for the root). */
  id: string;
  apiId: string;
  apiName: string | null;
  stage: string;
  /** The path after the domain; empty for the root. */
  path: string;
}

export interface DomainNameDetail extends DomainNameSummary {
  policy: string | null;
  tags: Record<string, string>;
  mappings: ApiMapping[];
}

export function domainKey(domainName: string, domainNameId: string | null): string {
  return domainNameId ? `${domainName}${DOMAIN_ID_SEPARATOR}${domainNameId}` : domainName;
}

export function parseDomainKey(key: string): { domainName: string; domainNameId?: string } {
  const [domainName = '', domainNameId] = key.split(DOMAIN_ID_SEPARATOR);
  return domainNameId ? { domainName, domainNameId } : { domainName };
}

/** Clearing a REST truststore URI leaves its version behind, so the URI decides. */
function toMutualTls(
  truststoreUri: string | undefined,
  truststoreVersion: string | undefined,
): MutualTlsSettings | null {
  if (!truststoreUri) return null;
  return { truststoreUri, truststoreVersion: truststoreVersion || null };
}

/** A v2 domain name as list, get and create return it (the name is optional in the last two). */
type HttpDomainNameFields = Omit<HttpDomainNameShape, 'DomainName'> & { DomainName?: string };

export function toHttpDomainName(domain: HttpDomainNameFields): DomainNameSummary {
  const configuration = domain.DomainNameConfigurations?.[0];
  const domainName = domain.DomainName ?? '';
  return {
    kind: 'http',
    key: domainName,
    domainName,
    domainNameId: null,
    arn: domain.DomainNameArn ?? null,
    endpointType: configuration?.EndpointType ?? 'REGIONAL',
    status: configuration?.DomainNameStatus ?? null,
    apiGatewayDomainName: configuration?.ApiGatewayDomainName ?? null,
    hostedZoneId: configuration?.HostedZoneId ?? null,
    securityPolicy: configuration?.SecurityPolicy ?? null,
    certificateArn: configuration?.CertificateArn ?? null,
    mutualTls: toMutualTls(
      domain.MutualTlsAuthentication?.TruststoreUri,
      domain.MutualTlsAuthentication?.TruststoreVersion,
    ),
    ownershipVerificationCertificateArn: configuration?.OwnershipVerificationCertificateArn ?? null,
  };
}

export function toRestDomainName(domain: RestDomainNameShape): DomainNameSummary {
  const domainName = domain.domainName ?? '';
  const domainNameId = domain.domainNameId ?? null;
  const isPrivate = domain.endpointConfiguration?.types?.includes('PRIVATE') ?? false;
  return {
    kind: 'rest',
    key: domainKey(domainName, domainNameId),
    domainName,
    domainNameId,
    arn: domain.domainNameArn ?? null,
    endpointType: domain.endpointConfiguration?.types?.[0] ?? 'REGIONAL',
    status: domain.domainNameStatus ?? null,
    apiGatewayDomainName: isPrivate ? null : (domain.regionalDomainName ?? null),
    hostedZoneId: domain.regionalHostedZoneId ?? null,
    securityPolicy: domain.securityPolicy ?? null,
    certificateArn: (isPrivate ? domain.certificateArn : domain.regionalCertificateArn) ?? null,
    mutualTls: toMutualTls(
      domain.mutualTlsAuthentication?.truststoreUri,
      domain.mutualTlsAuthentication?.truststoreVersion,
    ),
    ownershipVerificationCertificateArn: domain.ownershipVerificationCertificateArn ?? null,
  };
}

export function toHttpApiMapping(
  mapping: HttpApiMappingShape,
  apiNames: Map<string, string>,
): ApiMapping {
  return {
    id: mapping.ApiMappingId ?? '',
    apiId: mapping.ApiId ?? '',
    apiName: apiNames.get(mapping.ApiId ?? '') ?? null,
    stage: mapping.Stage ?? '',
    path: mapping.ApiMappingKey ?? '',
  };
}

export function toRestApiMapping(
  mapping: BasePathMapping,
  apiNames: Map<string, string>,
): ApiMapping {
  const basePath = mapping.basePath ?? ROOT_BASE_PATH;
  return {
    id: basePath,
    apiId: mapping.restApiId ?? '',
    apiName: apiNames.get(mapping.restApiId ?? '') ?? null,
    stage: mapping.stage ?? '',
    path: basePath === ROOT_BASE_PATH ? '' : basePath,
  };
}
