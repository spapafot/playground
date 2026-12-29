export interface StackSummary {
  /** The ARN. A deleted stack is found by it alone. */
  id: string;
  name: string;
  status: string;
  description: string | null;
  createdTime: string | null;
  updatedTime: string | null;
  deletedTime: string | null;
  /** Null for a stack that no other stack made. */
  parentId: string | null;
  rootId: string | null;
  driftStatus: string | null;
}

export interface StackParameter {
  key: string;
  /** "****" for a parameter with NoEcho. */
  value: string | null;
  resolvedValue: string | null;
}

export interface StackOutput {
  key: string;
  value: string | null;
  description: string | null;
  exportName: string | null;
}

export interface RollbackTrigger {
  arn: string;
  type: string;
}

export interface RollbackConfiguration {
  monitoringTimeInMinutes: number | null;
  triggers: RollbackTrigger[];
}

export interface StackDetail extends StackSummary {
  statusReason: string | null;
  detailedStatus: string | null;
  lastDriftCheckTime: string | null;
  terminationProtection: boolean;
  roleArn: string | null;
  disableRollback: boolean;
  retainExceptOnCreate: boolean;
  timeoutInMinutes: number | null;
  notificationArns: string[];
  rollbackConfiguration: RollbackConfiguration;
  parameters: StackParameter[];
  outputs: StackOutput[];
  tags: Record<string, string>;
  /** Newest first. */
  latestOperations: { id: string; type: string | null }[];
}

export interface ValidationFailure {
  logicalId: string | null;
  resourceType: string | null;
  name: string | null;
  path: string | null;
  reason: string | null;
}

export interface StackEvent {
  id: string;
  operationId: string | null;
  operationType: string | null;
  timestamp: string | null;
  logicalId: string | null;
  physicalId: string | null;
  resourceType: string | null;
  status: string | null;
  statusReason: string | null;
  detailedStatus: string | null;
  /** Set for the result of a check of the template, which has no status of its own. */
  validation: ValidationFailure | null;
}

export interface StackEvents {
  /** Newest first. */
  events: StackEvent[];
  hasOlderEvents: boolean;
}

export interface StackResource {
  logicalId: string;
  physicalId: string | null;
  type: string;
  status: string;
  statusReason: string | null;
  driftStatus: string | null;
  updatedTime: string | null;
}

export interface TemplateParameter {
  key: string;
  type: string;
  description: string | null;
  noEcho: boolean;
  /** Also true for the default of a NoEcho parameter, which the API does not answer. */
  hasDefault: boolean;
  defaultValue: string | null;
  allowedValues: string[];
  label: string | null;
}

export interface TemplateSummary {
  description: string | null;
  parameters: TemplateParameter[];
  parameterGroups: { label: string | null; keys: string[] }[];
  capabilities: string[];
  capabilitiesReason: string | null;
  resourceTypes: string[];
  transforms: string[];
}

export type TemplateStage = 'Original' | 'Processed';

export interface Template {
  body: string;
  stages: string[];
}

export interface StoredTemplate {
  url: string;
  bucket: string;
  key: string;
}

export type NewTemplateInput = { kind: 'body'; body: string } | { kind: 'url'; url: string };
export type TemplateInput = NewTemplateInput | { kind: 'previous' };
export type TemplateSummarySource = NewTemplateInput | { kind: 'stack'; stackId: string };

/** Without a value, CloudFormation keeps the one that the stack has. */
export interface ParameterInput {
  key: string;
  value?: string;
}

export interface StackSettingsInput {
  parameters: ParameterInput[];
  tags: Record<string, string>;
  capabilities: string[];
  roleArn?: string;
  notificationArns: string[];
  rollbackConfiguration: RollbackConfiguration;
  disableRollback: boolean;
  clientRequestToken: string;
}

export interface CreateStackInput extends StackSettingsInput {
  name: string;
  template: NewTemplateInput;
  retainExceptOnCreate: boolean;
  stackPolicy?: string;
  timeoutInMinutes?: number;
  terminationProtection: boolean;
}

/** What the page showed when the user decided. The API refuses to act on another state. */
export type LoadedStackState = Pick<StackSummary, 'status' | 'updatedTime'>;

export interface UpdateStackInput extends StackSettingsInput {
  template: TemplateInput;
  retainExceptOnCreate: boolean;
  stackPolicy?: string;
  /** With the policy that the page showed, when the update brings another one. */
  loaded: LoadedStackState & { stackPolicy?: string | null };
}

export interface DeleteStackInput {
  retainResources?: string[];
  force?: boolean;
  clientRequestToken: string;
}

export interface ChangeSetSummary {
  id: string;
  name: string;
  status: string;
  statusReason: string | null;
  executionStatus: string | null;
  createdTime: string | null;
  description: string | null;
  rootChangeSetId: string | null;
}

export interface ResourceChangeTarget {
  attribute?: string;
  name?: string;
  path?: string;
  requiresRecreation?: string;
  beforeValue?: string;
  afterValue?: string;
  attributeChangeType?: string;
}

export interface ResourceChange {
  action?: string;
  policyAction?: string;
  logicalResourceId?: string;
  physicalResourceId?: string;
  resourceType?: string;
  replacement?: string;
  scope?: string[];
  details?: { target?: ResourceChangeTarget; causingEntity?: string; changeSource?: string }[];
  /** Set for a nested stack that has its own change set. */
  changeSetId?: string;
  /** JSON texts of the resource. */
  beforeContext?: string;
  afterContext?: string;
}

export interface Change {
  type?: string;
  resourceChange?: ResourceChange;
}

export interface ChangeSetDetail extends ChangeSetSummary {
  stackId: string;
  stackName: string;
  parentChangeSetId: string | null;
  /** The template and the parameters are the ones that the stack has already. */
  isEmpty: boolean;
  disableRollback: boolean;
  includeNestedStacks: boolean;
  parameters: StackParameter[];
  tags: Record<string, string>;
  capabilities: string[];
  notificationArns: string[];
  rollbackConfiguration: RollbackConfiguration;
  changes: Change[];
  validationFailures: ValidationFailure[];
}

export interface CreateChangeSetInput extends StackSettingsInput {
  name: string;
  description?: string;
  template: TemplateInput;
  includeNestedStacks: boolean;
}

/** For a stack that exists. The options come from the state that the form was opened with. */
export interface ExistingStackChangeSetInput extends CreateChangeSetInput {
  loaded: LoadedStackState;
}

export interface CreatedChangeSet {
  id: string;
  stackId: string;
}

export interface ExecuteChangeSetInput {
  retainExceptOnCreate: boolean;
  clientRequestToken: string;
  loaded: LoadedStackState;
}

export interface StackExport {
  name: string;
  value: string | null;
  stackId: string;
}

export interface DriftDetection {
  id: string;
  status: string;
  statusReason: string | null;
  stackDriftStatus: string | null;
  driftedResourceCount: number | null;
  startedTime: string | null;
}

export interface PropertyDifference {
  path: string;
  expected: string | null;
  actual: string | null;
  type: string;
}

export interface ResourceDrift {
  logicalId: string;
  physicalId: string | null;
  type: string;
  status: string;
  checkedTime: string | null;
  differences: PropertyDifference[];
}
