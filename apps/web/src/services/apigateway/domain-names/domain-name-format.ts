import type { DomainKind } from './domain-names-types';

export const API_TYPE_LABELS: Record<DomainKind, string> = {
  http: 'HTTP',
  rest: 'REST',
};

const ENDPOINT_TYPE_LABELS: Record<string, string> = {
  REGIONAL: 'Regional',
  PRIVATE: 'Private',
  EDGE: 'Edge-optimized',
};

const SECURITY_POLICY_LABELS: Record<string, string> = {
  TLS_1_0: 'TLS 1.0',
  TLS_1_2: 'TLS 1.2',
};

/** API Gateway shows the mapping at the root of the domain as "(none)". */
export const ROOT_PATH_LABEL = '(none)';

export function formatEndpointType(endpointType: string): string {
  return ENDPOINT_TYPE_LABELS[endpointType] ?? endpointType;
}

export function formatSecurityPolicy(policy: string | null): string | null {
  return policy === null ? null : (SECURITY_POLICY_LABELS[policy] ?? policy);
}

export function formatMappingPath(path: string): string {
  return path === '' ? ROOT_PATH_LABEL : path;
}

export function isDomainKind(value: string | undefined): value is DomainKind {
  return value === 'http' || value === 'rest';
}
