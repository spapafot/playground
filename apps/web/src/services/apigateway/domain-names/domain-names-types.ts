/** HTTP and WebSocket APIs share domain names; REST APIs have their own in the emulator. */
export type DomainKind = 'http' | 'rest';
export type DomainEndpointType = 'REGIONAL' | 'PRIVATE';
export type SecurityPolicy = 'TLS_1_0' | 'TLS_1_2';

/** Callers must present a certificate that a certificate authority in the truststore signed. */
export interface MutualTlsSettings {
  truststoreUri: string;
  truststoreVersion: string | null;
}

export interface DomainNameSummary {
  kind: DomainKind;
  /** The domain name, or name+ID for a private REST domain name. */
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
  ownershipVerificationCertificateArn: string | null;
}

export interface ApiMapping {
  /** The mapping ID, or the REST base path ("(none)" for the root). */
  id: string;
  apiId: string;
  apiName: string | null;
  stage: string;
  /** Empty for the root of the domain. */
  path: string;
}

export interface DomainNameDetail extends DomainNameSummary {
  policy: string | null;
  tags: Record<string, string>;
  mappings: ApiMapping[];
}

export interface CreateDomainNameInput {
  kind: DomainKind;
  domainName: string;
  endpointType: DomainEndpointType;
  certificateArn: string;
  securityPolicy: SecurityPolicy;
  policy?: string;
  mutualTls?: MutualTlsInput;
  ownershipVerificationCertificateArn?: string;
  tags: Record<string, string>;
}

export interface MutualTlsInput {
  truststoreUri: string;
  truststoreVersion?: string;
}

export interface UpdateDomainNameInput {
  certificateArn: string;
  securityPolicy: SecurityPolicy;
  /** null turns mutual TLS off. */
  mutualTls: MutualTlsInput | null;
  ownershipVerificationCertificateArn?: string;
}

export interface ApiMappingInput {
  apiId: string;
  stage: string;
  path: string;
}

export interface AcmCertificate {
  arn: string;
  domainName: string;
  status: string | null;
}
