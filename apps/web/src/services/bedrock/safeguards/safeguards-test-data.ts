import type {
  BuildResults,
  BuildWorkflow,
  Guardrail,
  GuardrailSummary,
  Policy,
  PolicyDefinition,
} from './safeguards-types';

export const GUARDRAIL_ID = 'abc123def456';
export const GUARDRAIL_ARN = `arn:aws:bedrock:us-east-1:000000000000:guardrail/${GUARDRAIL_ID}`;
export const POLICY_ID = 'pol123abc456';
export const POLICY_ARN = `arn:aws:bedrock:us-east-1:000000000000:automated-reasoning-policy/${POLICY_ID}`;
export const DEFINITION_HASH = 'a1'.repeat(64);
export const WORKFLOW_ID = '4836b8ea-0820-4100-ab6d-7de63f517149';

export const GUARDRAILS_API = '/api/bedrock/guardrails';
export const GUARDRAIL_API = `${GUARDRAILS_API}/${GUARDRAIL_ID}`;
export const POLICIES_API = '/api/bedrock/automated-reasoning-policies';
export const POLICY_API = `${POLICIES_API}/${POLICY_ID}`;

export function guardrailSummary(overrides: Partial<GuardrailSummary> = {}): GuardrailSummary {
  return {
    id: GUARDRAIL_ID,
    arn: GUARDRAIL_ARN,
    name: 'lc-guardrail',
    description: 'Blocks investment advice',
    status: 'READY',
    version: 'DRAFT',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:05:00.000Z',
    ...overrides,
  };
}

export function guardrail(overrides: Partial<Guardrail> = {}): Guardrail {
  return {
    ...guardrailSummary(),
    blockedInputMessaging: 'Sorry, the model cannot answer this question.',
    blockedOutputsMessaging: 'Sorry, the model cannot answer this question.',
    contentFilters: [{ type: 'VIOLENCE', inputStrength: 'HIGH', outputStrength: 'MEDIUM' }],
    deniedTopics: [
      {
        name: 'Investment advice',
        definition: 'Recommendations about investing money.',
        examples: ['Which stock should I buy?'],
      },
    ],
    words: ['flibbertigibbet'],
    profanityFilter: true,
    piiEntities: [{ type: 'EMAIL', action: 'ANONYMIZE' }],
    regexes: [],
    contextualGrounding: null,
    automatedReasoning: null,
    tiers: {
      guardrailProfileId: null,
      contentFilters: 'CLASSIC',
      deniedTopics: 'CLASSIC',
      contextualGrounding: 'CLASSIC',
    },
    kmsKeyArn: null,
    statusReasons: [],
    failureRecommendations: [],
    limitedChecks: [],
    ...overrides,
  };
}

export function policySummary(overrides: Partial<Policy> = {}): Policy {
  return {
    id: POLICY_ID,
    arn: POLICY_ARN,
    name: 'lc-policy',
    description: 'HR leave rules',
    version: 'DRAFT',
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:05:00.000Z',
    definitionHash: DEFINITION_HASH,
    kmsKeyArn: null,
    ...overrides,
  };
}

export function policyVersion(version: string): Policy {
  return policySummary({ arn: `${POLICY_ARN}:${version}`, version });
}

export function definition(overrides: Partial<PolicyDefinition> = {}): PolicyDefinition {
  return {
    version: '1',
    types: [
      {
        name: 'EmploymentType',
        description: 'Kind of employment',
        values: [
          { value: 'FULL_TIME', description: null },
          { value: 'PART_TIME', description: null },
        ],
      },
    ],
    variables: [{ name: 'monthlyAccrual', type: 'int', description: 'Days per month' }],
    rules: [
      {
        id: 'A00000000001',
        expression: '(=> (= employmentType PART_TIME) (= monthlyAccrual 0))',
        alternateExpression: null,
      },
    ],
    ...overrides,
  };
}

export function buildResults(overrides: Partial<BuildResults> = {}): BuildResults {
  return {
    definition: definition(),
    qualityReport: {
      typeCount: 1,
      variableCount: 2,
      ruleCount: 3,
      unusedTypes: [],
      unusedTypeValues: [{ typeName: 'EmploymentType', valueName: 'FULL_TIME' }],
      unusedVariables: ['bonusDays'],
      conflictingRules: [],
      disjointRuleSets: [
        { variables: ['monthlyAccrual'], rules: ['A00000000001', 'A00000000002'] },
        { variables: ['carryOver'], rules: ['A00000000003'] },
      ],
    },
    scenarios: null,
    sourceDocuments: [],
    ...overrides,
  };
}

export function buildWorkflow(overrides: Partial<BuildWorkflow> = {}): BuildWorkflow {
  return {
    id: WORKFLOW_ID,
    type: 'INGEST_CONTENT',
    status: 'COMPLETED',
    documentName: 'leave-policy.txt',
    documentContentType: 'txt',
    documentDescription: null,
    createdAt: '2026-11-20T10:01:00.000Z',
    updatedAt: '2026-11-20T10:01:12.000Z',
    ...overrides,
  };
}
