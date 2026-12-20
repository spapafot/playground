import type { Analyzer, ArchiveRule, Finding } from './access-analyzer-api';

export const ANALYZERS_URL = '/api/iam/access-analyzer/analyzers';
export const EXTERNAL_ANALYZER = 'external-analyzer';
export const CREATED_AT = '2026-12-20T07:00:00.000Z';
export const FINDING_ID = 'finding-1';

export function analyzerUrl(name: string): string {
  return `${ANALYZERS_URL}/${name}`;
}

export function createAnalyzer(overrides: Partial<Analyzer> = {}): Analyzer {
  const name = overrides.name ?? EXTERNAL_ANALYZER;
  return {
    name,
    arn: `arn:aws:access-analyzer:us-east-1:000000000000:analyzer/${name}`,
    type: 'ACCOUNT',
    status: 'ACTIVE',
    createdAt: CREATED_AT,
    lastResourceAnalyzed: null,
    lastResourceAnalyzedAt: null,
    tags: {},
    ...overrides,
  };
}

export function createFinding(overrides: Partial<Finding> = {}): Finding {
  return {
    id: FINDING_ID,
    resource: 'arn:aws:iam::000000000000:role/shared-role',
    resourceType: 'AWS::IAM::Role',
    resourceOwnerAccount: '000000000000',
    principal: { AWS: '111122223333' },
    actions: ['sts:AssumeRole'],
    condition: {},
    isPublic: false,
    sources: [],
    status: 'ACTIVE',
    error: null,
    createdAt: CREATED_AT,
    analyzedAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}

export function createArchiveRule(overrides: Partial<ArchiveRule> = {}): ArchiveRule {
  return {
    ruleName: 'trusted-account',
    criteria: [{ key: 'principal.AWS', operator: 'eq', values: ['111122223333'] }],
    createdAt: CREATED_AT,
    updatedAt: CREATED_AT,
    ...overrides,
  };
}
