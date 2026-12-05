import {
  type AutomatedReasoningPolicyBuildDocumentContentType,
  type AutomatedReasoningPolicyDefinition,
  type AutomatedReasoningPolicySummary,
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
  ListTagsForResourceCommand,
  ResourceNotFoundException,
  StartAutomatedReasoningPolicyBuildWorkflowCommand,
  TagResourceCommand,
  UntagResourceCommand,
  UpdateAutomatedReasoningPolicyCommand,
} from '@aws-sdk/client-bedrock';
import type { BedrockContext } from '../bedrock-context.js';
import {
  diffTags,
  fromBedrockTags,
  textOrNull,
  toBedrockTags,
  toIsoString,
} from './safeguards-format.js';

const DRAFT_VERSION = 'DRAFT';
const HTTP_NOT_FOUND = 404;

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
  tags?: Record<string, string>;
}

export interface UpdatePolicyInput {
  name: string;
  /** Empty or missing keeps the current description: the emulator refuses an empty one. */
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
  return { ...toPolicySummaryDto(policy), definitionHash: textOrNull(policy.definitionHash) };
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
      tags: tags.length > 0 ? tags : undefined,
    }),
  );
  return getPolicyByArn(context, response.policyArn ?? '');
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

/** UpdateAutomatedReasoningPolicy requires the definition, so the DRAFT's is sent back as is. */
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
      description: input.description || undefined,
    }),
  );
  return getPolicyByArn(context, policyArn);
}

/** With force, versions and build workflows go too; a policy a guardrail uses is refused. */
export async function deletePolicy(
  context: BedrockContext,
  identifier: string,
  force: boolean,
): Promise<void> {
  const policyArn = await resolvePolicyArn(context, identifier);
  await context.bedrock().send(new DeleteAutomatedReasoningPolicyCommand({ policyArn, force }));
}

async function getBuildWorkflow(
  context: BedrockContext,
  policyArn: string,
  buildWorkflowId: string,
): Promise<BuildWorkflowDto> {
  const response = await context
    .bedrock()
    .send(new GetAutomatedReasoningPolicyBuildWorkflowCommand({ policyArn, buildWorkflowId }));
  return toBuildWorkflowDto(response);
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
  const workflows = await Promise.all(ids.map((id) => getBuildWorkflow(context, policyArn, id)));
  return workflows.sort((first, second) =>
    (second.createdAt ?? '').localeCompare(first.createdAt ?? ''),
  );
}

/** INGEST_CONTENT with one document: the console's "New policy from a text document". */
export async function startBuildWorkflow(
  context: BedrockContext,
  identifier: string,
  document: PolicyDocumentInput,
): Promise<BuildWorkflowDto> {
  const policyArn = await resolvePolicyArn(context, identifier);
  const response = await context.bedrock().send(
    new StartAutomatedReasoningPolicyBuildWorkflowCommand({
      policyArn,
      buildWorkflowType: 'INGEST_CONTENT',
      sourceContent: {
        workflowContent: {
          documents: [
            {
              document: Buffer.from(document.contentBase64, 'base64'),
              documentContentType: document.contentType,
              documentName: document.name,
              documentDescription: document.description || undefined,
            },
          ],
        },
      },
    }),
  );
  return getBuildWorkflow(context, policyArn, response.buildWorkflowId ?? '');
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
  const response = await context.bedrock().send(
    new CreateAutomatedReasoningPolicyVersionCommand({
      policyArn,
      lastUpdatedDefinitionHash: definitionHash,
    }),
  );
  return getPolicyByArn(context, response.policyArn ?? '');
}

export async function getPolicyTags(
  context: BedrockContext,
  identifier: string,
): Promise<Record<string, string>> {
  const resourceARN = await resolvePolicyArn(context, identifier);
  const response = await context.bedrock().send(new ListTagsForResourceCommand({ resourceARN }));
  return fromBedrockTags(response.tags);
}

/** Replaces the whole tag set: removed keys are untagged, new and changed ones tagged. */
export async function setPolicyTags(
  context: BedrockContext,
  identifier: string,
  tags: Record<string, string>,
): Promise<void> {
  const resourceARN = await resolvePolicyArn(context, identifier);
  const current = await context.bedrock().send(new ListTagsForResourceCommand({ resourceARN }));
  const { removedKeys, changedTags } = diffTags(fromBedrockTags(current.tags), tags);
  if (removedKeys.length > 0) {
    await context.bedrock().send(new UntagResourceCommand({ resourceARN, tagKeys: removedKeys }));
  }
  if (changedTags.length > 0) {
    await context.bedrock().send(new TagResourceCommand({ resourceARN, tags: changedTags }));
  }
}
