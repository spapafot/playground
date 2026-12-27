// DTOs of apps/api/src/services/lightsail/domains. CertificateSummary is shared (distributions
// pick certificates) and lives in ../lightsail-types.
import type { LightsailTag, LightsailTagInput } from '../lightsail-types';

/** The record types a DNS zone holds, in the order the record type picker lists them. */
export const DOMAIN_ENTRY_TYPES = ['A', 'AAAA', 'CNAME', 'MX', 'NS', 'SRV', 'TXT'] as const;
export type DomainEntryType = (typeof DOMAIN_ENTRY_TYPES)[number];

/** One DNS record; the name is the full domain name (www.example.com). */
export interface DomainEntrySummary {
  id: string;
  name: string;
  type: string;
  target: string;
  /** An A record that resolves to a load balancer or distribution by its DNS name. */
  isAlias: boolean;
}

export interface DomainSummary {
  name: string;
  arn: string | null;
  createdAt: string | null;
  entries: DomainEntrySummary[];
  tags: LightsailTag[];
}

export interface DomainEntryInput {
  name: string;
  type: DomainEntryType;
  target: string;
  isAlias: boolean;
}

export interface CreateDomainInput {
  domainName: string;
  tags: LightsailTagInput[];
}

/** A Lightsail resource an alias A record can resolve to. */
export interface AliasTarget {
  resourceType: 'LoadBalancer' | 'Distribution' | 'ContainerService';
  name: string;
  dnsName: string;
}

export interface CreateCertificateInput {
  certificateName: string;
  domainName: string;
  subjectAlternativeNames: string[];
  tags: LightsailTagInput[];
}
