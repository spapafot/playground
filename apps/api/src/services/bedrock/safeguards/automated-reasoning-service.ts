import {
  type AutomatedReasoningPolicyBuildDocumentContentType,
  type AutomatedReasoningPolicyDefinition,
  type AutomatedReasoningPolicySummary,
  type AutomatedReasoningPolicyWorkflowTypeContent,
  CancelAutomatedReasoningPolicyBuildWorkflowCommand,
  CreateAutomatedReasoningPolicyCommand,
  CreateAutomatedReasoningPolicyVersionCommand,
  DeleteAutomatedReasoningPolicyCommand,
  ExportAutomatedReasoningPolicyVersionCommand,
  GetAutomatedReasoningPolicyBuildWorkflowCommand,
  type GetAutomatedReasoningPolicyBuildWorkflowResponse,
  GetAutomatedReasoningPolicyCommand,
  type GetAutomatedReasoningPolicyResponse,
  ListAutomatedReasoningPoliciesCommand,
  ListAutomatedReasoningPolicyBuildWorkflowsCommand,
  ResourceNotFoundException,
  ServiceQuotaExceededException,
  StartAutomatedReasoningPolicyBuildWorkflowCommand,
  UpdateAutomatedReasoningPolicyCommand,
} from '@aws-sdk/client-bedrock';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readBack } from '../../shared/read-back.js';
import type { BedrockContext } from '../bedrock-context.js';
import {
  getResourceTags,
  type SaveTagsInput,
  saveResourceTags,
  type TagMap,
  toBedrockTags,
} from '../shared/bedrock-tags.js';
import { refuseOldState } from '../shared/refuse-old-state.js';
import { assertNoGuardrailUses } from './policy-usage.js';
import { textOrNull, toIsoString } from './safeguards-format.js';

const DRAFT_VERSION = 'DRAFT';
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

export interface PolicySummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  /** DRAFT for the working policy, "1", "2", ... for versions. */
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PolicyDto extends PolicySummaryDto {
  /** What CreateAutomatedReasoningPolicyVersion needs to snapshot this definition. */
  definitionHash: string | null;
  /** Null for a key that AWS owns. */
  kmsKeyArn: string | null;
}

export interface PolicyDefinitionDto {
  version: string | null;
  types: Array<{
    name: string;
    description: string | null;
    values: Array<{ value: string; description: string | null }>;
  }>;
  variables: Array<{ name: string; type: string; description: string | null }>;
  rules: Array<{ id: string; expression: string; alternateExpression: string | null }>;
}

export interface BuildWorkflowDto {
  id: string;
  /** INGEST_CONTENT, IMPORT_POLICY, REFINE_POLICY, ... */
  type: string;
  /** SCHEDULED > PREPROCESSING > BUILDING > TESTING > COMPLETED, or FAILED, CANCELLED. */
  status: string;
  documentName: string | null;
  documentContentType: string | null;
  documentDescription: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreatePolicyInput {
  name: string;
  description?: string;
  /** "Import from existing policy": a definition to start from. */
  policyDefinition?: AutomatedReasoningPolicyDefinition;
  kmsKeyArn?: string;
  tags?: Record<string, string>;
}

export interface UpdatePolicyInput {
  name?: string;
  description?: string;
}

export interface PolicyDocumentInput {
  /** The file name, for example leave-policy.txt. */
  name: string;
  contentType: AutomatedReasoningPolicyBuildDocumentContentType;
  /** The document bytes, base64-encoded. */
  contentBase64: string;
  description?: string;
}

/** Every build starts from the policy's working draft. */
export type StartBuildInput =
  | { type: 'INGEST_CONTENT'; document: PolicyDocumentInput }
  | { type: 'IMPORT_POLICY' | 'GENERATE_POLICY_SCENARIOS' };

export function toPolicySummaryDto(
  policy: AutomatedReasoningPolicySummary | GetAutomatedReasoningPolicyResponse,
): PolicySummaryDto {
  return {
    id: policy.policyId ?? '',
    arn: policy.policyArn ?? '',
    name: policy.name ?? '',
    description: textOrNull(policy.description),
    version: policy.version ?? DRAFT_VERSION,
    createdAt: toIsoString(policy.createdAt),
    updatedAt: toIsoString(policy.updatedAt),
  };
}

export function toPolicyDto(policy: GetAutomatedReasoningPolicyResponse): PolicyDto {
  return {
    ...toPolicySummaryDto(policy),
    definitionHash: textOrNull(policy.definitionHash),
    kmsKeyArn: textOrNull(policy.kmsKeyArn),
  };
}

export function toPolicyDefinitionDto(
  definition: AutomatedReasoningPolicyDefinition | undefined,
): PolicyDefinitionDto {
  return {
    version: textOrNull(definition?.version),
    types: (definition?.types ?? []).map((type) => ({
      name: type.name ?? '',
      description: textOrNull(type.description),
      values: (type.values ?? []).map((value) => ({
        value: value.value ?? '',
        description: textOrNull(value.description),
      })),
    })),
    variables: (definition?.variables ?? []).map((variable) => ({
      name: variable.name ?? '',
      type: variable.type ?? '',
      description: textOrNull(variable.description),
    })),
    rules: (definition?.rules ?? []).map((rule) => ({
      id: rule.id ?? '',
      expression: rule.expression ?? '',
      alternateExpression: textOrNull(rule.alternateExpression),
    })),
  };
}

export function toBuildWorkflowDto(
  workflow: GetAutomatedReasoningPolicyBuildWorkflowResponse,
): BuildWorkflowDto {
  return {
    id: workflow.buildWorkflowId ?? '',
    type: workflow.buildWorkflowType ?? '',
    status: workflow.status ?? '',
    documentName: textOrNull(workflow.documentName),
    documentContentType: textOrNull(workflow.documentContentType),
    documentDescription: textOrNull(workflow.documentDescription),
    createdAt: toIsoString(workflow.createdAt),
    updatedAt: toIsoString(workflow.updatedAt),
  };
}

function byNewestVersion(first: PolicySummaryDto, second: PolicySummaryDto): number {
  return Number(second.version) - Number(first.version);
}

/** Without a policy ARN, every policy's DRAFT; with one, that policy's DRAFT and versions. */
async function listPolicySummaries(
  context: BedrockContext,
  policyArn?: string,
): Promise<PolicySummaryDto[]> {
  const policies: PolicySummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListAutomatedReasoningPoliciesCommand({ policyArn, nextToken }));
    policies.push(...(response.automatedReasoningPolicySummaries ?? []).map(toPolicySummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return policies;
}

export async function listPolicies(context: BedrockContext): Promise<PolicySummaryDto[]> {
  return (await listPolicySummaries(context)).filter((policy) => policy.version === DRAFT_VERSION);
}

/**
 * Every Automated Reasoning operation needs the policy ARN (a bare id is a ValidationException),
 * so an id is looked up in the policy list.
 */
export async function resolvePolicyArn(
  context: BedrockContext,
  identifier: string,
): Promise<string> {
  if (identifier.startsWith('arn:')) return identifier;
  const policy = (await listPolicies(context)).find((summary) => summary.id === identifier);
  if (!policy) {
    throw new ResourceNotFoundException({
      message: `No Automated Reasoning policy has the id ${identifier}.`,
      $metadata: { httpStatusCode: HTTP_NOT_FOUND },
    });
  }
  return policy.arn;
}

async function getPolicyByArn(context: BedrockContext, policyArn: string): Promise<PolicyDto> {
  const response = await context
    .bedrock()
    .send(new GetAutomatedReasoningPolicyCommand({ policyArn }));
  return toPolicyDto(response);
}

export async function getPolicy(context: BedrockContext, identifier: string): Promise<PolicyDto> {
  return getPolicyByArn(context, await resolvePolicyArn(context, identifier));
}

export async function createPolicy(
  context: BedrockContext,
  input: CreatePolicyInput,
): Promise<PolicyDto> {
  const tags = toBedrockTags(input.tags);
  const response = await context.bedrock().send(
    new CreateAutomatedReasoningPolicyCommand({
      name: input.name,
      description: input.description || undefined,
      policyDefinition: input.policyDefinition,
      kmsKeyId: input.kmsKeyArn,
      tags: tags.length > 0 ? tags : undefined,
    }),
  );
  return readBack('The policy was created', () =>
    getPolicyByArn(context, response.policyArn ?? ''),
  );
}

async function exportDefinition(
  context: BedrockContext,
  policyArn: string,
): Promise<AutomatedReasoningPolicyDefinition | undefined> {
  const response = await context
    .bedrock()
    .send(new ExportAutomatedReasoningPolicyVersionCommand({ policyArn }));
  return response.policyDefinition;
}

/** The DRAFT definition: its types, variables and rules. */
export async function getPolicyDefinition(
  context: BedrockContext,
  identifier: string,
): Promise<PolicyDefinitionDto> {
  return toPolicyDefinitionDto(
    await exportDefinition(context, await resolvePolicyArn(context, identifier)),
  );
}

/** Replaces the whole definition of the DRAFT; `loaded` is the one that the page was opened with. */
export async function updatePolicyDefinition(
  context: BedrockContext,
  identifier: string,
  definition: AutomatedReasoningPolicyDefinition,
  loaded: unknown,
): Promise<void> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const current = toPolicyDefinitionDto(await exportDefinition(context, policyArn));
  assertLoadedState('The definition of the policy', loaded, current);
  await context
    .bedrock()
    .send(new UpdateAutomatedReasoningPolicyCommand({ policyArn, policyDefinition: definition }));
}

/**
 * Changes the name or the description that the input names. UpdateAutomatedReasoningPolicy requires
 * the definition, so the DRAFT's is sent back as is, and it keeps a name or a description that is
 * left out.
 */
export async function updatePolicy(
  context: BedrockContext,
  identifier: string,
  input: UpdatePolicyInput,
): Promise<PolicyDto> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const policyDefinition = await exportDefinition(context, policyArn);
  await context.bedrock().send(
    new UpdateAutomatedReasoningPolicyCommand({
      policyArn,
      policyDefinition,
      name: input.name,
      description: input.description,
    }),
  );
  return getPolicyByArn(context, policyArn);
}

/** With force, versions and build workflows go too. A policy that a guardrail uses stays. */
export async function deletePolicy(
  context: BedrockContext,
  identifier: string,
  force: boolean,
): Promise<void> {
  const policyArn = await resolvePolicyArn(context, identifier);
  await assertNoGuardrailUses(context, policyArn);
  await context.bedrock().send(new DeleteAutomatedReasoningPolicyCommand({ policyArn, force }));
}

async function getBuildWorkflowOf(
  context: BedrockContext,
  policyArn: string,
  buildWorkflowId: string,
): Promise<BuildWorkflowDto> {
  const response = await context
    .bedrock()
    .send(new GetAutomatedReasoningPolicyBuildWorkflowCommand({ policyArn, buildWorkflowId }));
  return toBuildWorkflowDto(response);
}

export async function getBuildWorkflow(
  context: BedrockContext,
  identifier: string,
  buildWorkflowId: string,
): Promise<BuildWorkflowDto> {
  const policyArn = await resolvePolicyArn(context, identifier);
  return getBuildWorkflowOf(context, policyArn, buildWorkflowId);
}

/**
 * The policy's builds, newest first. Each is read on its own for its document, which the list
 * leaves out; a policy has few builds.
 */
export async function listBuildWorkflows(
  context: BedrockContext,
  identifier: string,
): Promise<BuildWorkflowDto[]> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const ids: string[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListAutomatedReasoningPolicyBuildWorkflowsCommand({ policyArn, nextToken }));
    ids.push(
      ...(response.automatedReasoningPolicyBuildWorkflowSummaries ?? []).map(
        (summary) => summary.buildWorkflowId ?? '',
      ),
    );
    nextToken = response.nextToken;
  } while (nextToken);
  const workflows = await Promise.all(ids.map((id) => getBuildWorkflowOf(context, policyArn, id)));
  return workflows.sort((first, second) =>
    (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
  );
}

function toBuildDocuments(
  document: PolicyDocumentInput,
): AutomatedReasoningPolicyWorkflowTypeContent {
  return {
    documents: [
      {
        document: Buffer.from(document.contentBase64, 'base64'),
        documentContentType: document.contentType,
        documentName: document.name,
        documentDescription: document.description || undefined,
      },
    ],
  };
}

/** Bedrock's own message names an ARN and a quota increase, and not that finished builds count. */
function toBuildStartError(error: unknown): unknown {
  if (!(error instanceof ServiceQuotaExceededException)) return error;
  return Object.assign(
    new Error(
      'The policy has as many builds as Bedrock allows. Completed, failed and cancelled ones count too. Delete a build of the policy, then try again.',
      { cause: error },
    ),
    { name: 'TooManyBuilds', $metadata: { httpStatusCode: HTTP_CONFLICT } },
  );
}

/**
 * Starts a build from the working draft. AWS replaces the rules of a policy by those of a document
 * unless the definition comes along, which it then extends.
 */
export async function startBuildWorkflow(
  context: BedrockContext,
  identifier: string,
  input: StartBuildInput,
): Promise<BuildWorkflowDto> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const policyDefinition = await exportDefinition(context, policyArn);
  const response = await context
    .bedrock()
    .send(
      new StartAutomatedReasoningPolicyBuildWorkflowCommand({
        policyArn,
        buildWorkflowType: input.type,
        sourceContent: {
          policyDefinition,
          workflowContent:
            input.type === 'INGEST_CONTENT' ? toBuildDocuments(input.document) : undefined,
        },
      }),
    )
    .catch((error: unknown) => {
      throw toBuildStartError(error);
    });
  return readBack('The build was started', () =>
    getBuildWorkflowOf(context, policyArn, response.buildWorkflowId ?? ''),
  );
}

export async function cancelBuildWorkflow(
  context: BedrockContext,
  identifier: string,
  buildWorkflowId: string,
): Promise<void> {
  const policyArn = await resolvePolicyArn(context, identifier);
  await context
    .bedrock()
    .send(new CancelAutomatedReasoningPolicyBuildWorkflowCommand({ policyArn, buildWorkflowId }));
}

/** The numbered versions, newest first, each with its definition hash. */
export async function listPolicyVersions(
  context: BedrockContext,
  identifier: string,
): Promise<PolicyDto[]> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const versions = (await listPolicySummaries(context, policyArn))
    .filter((summary) => summary.version !== DRAFT_VERSION)
    .sort(byNewestVersion);
  return Promise.all(versions.map((version) => getPolicyByArn(context, version.arn)));
}

/** A snapshot of the DRAFT; an outdated definition hash is a ConflictException. */
export async function createPolicyVersion(
  context: BedrockContext,
  identifier: string,
  definitionHash: string,
): Promise<PolicyDto> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const response = await refuseOldState(
    'The definition changed since you opened this page. No version was created. The page shows the definition as it is now.',
    () =>
      context.bedrock().send(
        new CreateAutomatedReasoningPolicyVersionCommand({
          policyArn,
          lastUpdatedDefinitionHash: definitionHash,
        }),
      ),
  );
  return readBack('The version was created', () =>
    getPolicyByArn(context, response.policyArn ?? ''),
  );
}

export async function getPolicyTags(context: BedrockContext, identifier: string): Promise<TagMap> {
  return getResourceTags(context.bedrock(), await resolvePolicyArn(context, identifier));
}

export async function setPolicyTags(
  context: BedrockContext,
  identifier: string,
  input: SaveTagsInput,
): Promise<void> {
  await saveResourceTags(context.bedrock(), await resolvePolicyArn(context, identifier), input);
}
