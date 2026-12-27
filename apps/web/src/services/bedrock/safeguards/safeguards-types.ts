/** Shapes the safeguards routes return (apps/api/src/services/bedrock/safeguards). */

export const DRAFT_VERSION = 'DRAFT';

export type FilterStrength = 'NONE' | 'LOW' | 'MEDIUM' | 'HIGH';
export type HarmfulCategory = 'HATE' | 'INSULTS' | 'SEXUAL' | 'VIOLENCE' | 'MISCONDUCT';
export type ContentFilterType = HarmfulCategory | 'PROMPT_ATTACK';
/** ANONYMIZE is the console's "Mask". */
export type SensitiveAction = 'BLOCK' | 'ANONYMIZE' | 'NONE';
export type GuardrailSource = 'INPUT' | 'OUTPUT';

export interface GuardrailSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string;
  /** DRAFT for the working draft, "1", "2", ... for versions. */
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface ContentFilter {
  type: string;
  inputStrength: string;
  outputStrength: string;
}

export interface DeniedTopic {
  name: string;
  definition: string;
  examples: string[];
}

export interface PiiEntity {
  type: string;
  action: string;
}

export interface RegexFilter {
  name: string;
  pattern: string;
  action: string;
  description: string | null;
}

export interface ContextualGrounding {
  groundingThreshold: number | null;
  relevanceThreshold: number | null;
}

export interface AutomatedReasoningCheck {
  /** Policy or policy version ARNs. */
  policyArns: string[];
  confidenceThreshold: number | null;
}

/** OFF, or the action of one direction; NONE only detects. */
export type LimitedAction = 'OFF' | SensitiveAction;

/** A stored filter that is off or acts in another way than its entry says. No form sets this. */
export interface LimitedCheck {
  list:
    | 'contentFilters'
    | 'deniedTopics'
    | 'words'
    | 'profanityFilter'
    | 'piiEntities'
    | 'regexes'
    | 'contextualGrounding';
  /** The type, the name or the text of the entry. */
  entry: string;
  /** Null when the filter works as its entry says. */
  prompts: LimitedAction | null;
  responses: LimitedAction | null;
}

export type GuardrailTier = 'CLASSIC' | 'STANDARD';

/** The policies that have a safeguard tier. */
export type TieredPolicy = 'contentFilters' | 'deniedTopics' | 'contextualGrounding';

/** The tiers with the guardrail profile (Cross-Region inference) that the Standard tier needs. */
export interface GuardrailTiers extends Record<TieredPolicy, GuardrailTier> {
  guardrailProfileId: string | null;
}

/** What a guardrail's policies hold; the details page and the wizard's review show it. */
export interface GuardrailPolicies {
  contentFilters: ContentFilter[];
  deniedTopics: DeniedTopic[];
  words: string[];
  profanityFilter: boolean;
  piiEntities: PiiEntity[];
  regexes: RegexFilter[];
  contextualGrounding: ContextualGrounding | null;
  automatedReasoning: AutomatedReasoningCheck | null;
  tiers: GuardrailTiers;
  limitedChecks: LimitedCheck[];
}

export interface Guardrail extends GuardrailSummary, GuardrailPolicies {
  blockedInputMessaging: string;
  blockedOutputsMessaging: string;
  kmsKeyArn: string | null;
  statusReasons: string[];
  failureRecommendations: string[];
}

/** The body of POST /guardrails. */
export interface GuardrailInput {
  name: string;
  description?: string;
  blockedInputMessaging: string;
  blockedOutputsMessaging: string;
  contentFilters?: Array<{
    type: ContentFilterType;
    inputStrength: FilterStrength;
    outputStrength: FilterStrength;
  }>;
  deniedTopics?: Array<{ name: string; definition: string; examples?: string[] }>;
  words?: string[];
  profanityFilter?: boolean;
  piiEntities?: Array<{ type: string; action: SensitiveAction }>;
  regexes?: Array<{ name: string; pattern: string; action: SensitiveAction; description?: string }>;
  contextualGrounding?: { groundingThreshold?: number; relevanceThreshold?: number };
  automatedReasoning?: { policyArns: string[]; confidenceThreshold?: number };
  tiers?: GuardrailTiers;
  kmsKeyArn?: string;
  tags?: Record<string, string>;
}

/** The parts of a guardrail that go in as a whole. */
export type GuardrailParts = Omit<GuardrailPolicies, 'profanityFilter' | 'limitedChecks'> &
  Pick<Guardrail, 'kmsKeyArn'>;

/**
 * The body of PATCH /guardrails/:id: only what the user changed. An empty text or list and null
 * remove what is stored.
 */
export interface GuardrailChanges extends Partial<
  Omit<
    GuardrailInput,
    'deniedTopics' | 'regexes' | 'contextualGrounding' | 'automatedReasoning' | 'kmsKeyArn' | 'tags'
  >
> {
  /** `storedName` is the name that a renamed entry had. */
  deniedTopics?: Array<NonNullable<GuardrailInput['deniedTopics']>[number] & StoredName>;
  regexes?: Array<NonNullable<GuardrailInput['regexes']>[number] & StoredName>;
  contextualGrounding?: GuardrailInput['contextualGrounding'] | null;
  automatedReasoning?: GuardrailInput['automatedReasoning'] | null;
  kmsKeyArn?: string | null;
  /** The state that the changed parts were built from; a save from an older one is refused. */
  loaded?: Partial<GuardrailParts>;
}

interface StoredName {
  storedName?: string;
}

export interface ApplyGuardrailInput {
  source: GuardrailSource;
  version: string;
  text: string;
  groundingSource?: string;
  query?: string;
}

export type GuardrailFindingPolicy =
  | 'CONTENT'
  | 'TOPIC'
  | 'WORD'
  | 'SENSITIVE_INFORMATION'
  | 'CONTEXTUAL_GROUNDING'
  | 'AUTOMATED_REASONING';

export interface GuardrailFinding {
  policy: GuardrailFindingPolicy;
  type: string;
  name: string | null;
  match: string | null;
  action: string;
  detected: boolean | null;
  confidence: string | null;
  filterStrength: string | null;
  score: number | null;
  threshold: number | null;
}

export interface ApplyGuardrailResult {
  /** NONE or GUARDRAIL_INTERVENED. */
  action: string;
  actionReason: string | null;
  outputs: string[];
  findings: GuardrailFinding[];
}

export interface PolicySummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface Policy extends PolicySummary {
  definitionHash: string | null;
  kmsKeyArn: string | null;
}

export interface PolicyDefinition {
  version: string | null;
  types: Array<{
    name: string;
    description: string | null;
    values: Array<{ value: string; description: string | null }>;
  }>;
  variables: Array<{ name: string; type: string; description: string | null }>;
  rules: Array<{ id: string; expression: string; alternateExpression: string | null }>;
}

/** A definition as an imported JSON file holds it (ExportAutomatedReasoningPolicyVersion). */
export interface PolicyDefinitionInput {
  version?: string;
  types?: Array<{
    name: string;
    description?: string;
    values: Array<{ value: string; description?: string }>;
  }>;
  variables?: Array<{ name: string; type: string; description: string }>;
  rules?: Array<{ id: string; expression: string; alternateExpression?: string }>;
}

export interface BuildWorkflow {
  id: string;
  type: string;
  status: string;
  documentName: string | null;
  documentContentType: string | null;
  documentDescription: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface QualityReport {
  typeCount: number;
  variableCount: number;
  ruleCount: number;
  unusedTypes: string[];
  unusedTypeValues: Array<{ typeName: string; valueName: string }>;
  unusedVariables: string[];
  /** Rule ids. */
  conflictingRules: string[];
  disjointRuleSets: Array<{ variables: string[]; rules: string[] }>;
}

export interface PolicyScenario {
  /** The formal logic (SMT-LIB). */
  expression: string;
  /** The same in natural language. */
  alternateExpression: string;
  expectedResult: string;
  ruleIds: string[];
}

/** Null for what this build didn't make. */
export interface BuildResults {
  definition: PolicyDefinition | null;
  qualityReport: QualityReport | null;
  scenarios: PolicyScenario[] | null;
  sourceDocuments: Array<{ assetId: string; name: string }>;
}

export interface SourceDocument {
  name: string;
  /** "txt" or "pdf". */
  contentType: string;
  contentBase64: string;
}

export type PolicyDocumentType = 'txt' | 'pdf';

export interface PolicyDocument {
  name: string;
  contentType: PolicyDocumentType;
  contentBase64: string;
  description?: string;
}

/** Every build starts from the policy's working draft. */
export type StartBuildInput =
  | { type: 'INGEST_CONTENT'; document: PolicyDocument }
  | { type: 'IMPORT_POLICY' | 'GENERATE_POLICY_SCENARIOS' };

export interface CreatePolicyInput {
  name: string;
  description?: string;
  policyDefinition?: PolicyDefinitionInput;
  kmsKeyArn?: string;
  tags?: Record<string, string>;
}

/** Only what the user changed; a field that is left out stays as it is. */
export type UpdatePolicyInput = Partial<Record<'name' | 'description', string>>;
