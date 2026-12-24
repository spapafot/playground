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

/** Only the settings that change. */
export interface UpdateDomainNameInput {
  certificateArn?: string | null;
  /** The dialog offers two; a newer stored one is never sent, only kept. */
  securityPolicy?: string | null;
  /** null turns mutual TLS off. */
  mutualTls?: MutualTlsInput | null;
  ownershipVerificationCertificateArn?: string;
  /** With new mutual TLS settings: the stored ones, which the API refuses to replace by others. */
  loaded?: Pick<DomainNameSummary, 'mutualTls'>;
}

export interface ApiMappingInput {
  apiId: string;
  stage: string;
  path: string;
}

/** Only what changes in a mapping. */
export type ApiMappingChanges = Partial<ApiMappingInput> & {
  /** The stored target; the API refuses a new one when that is another one by now. */
  loaded?: { apiId: string; stage: string };
};

export interface SavePolicyInput {
  policy: string;
  /** The policy that the dialog was opened with. */
  loaded: string | null;
}
