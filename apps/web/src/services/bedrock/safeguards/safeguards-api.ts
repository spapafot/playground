import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput } from '../bedrock-types';
import type {
  ApplyGuardrailInput,
  ApplyGuardrailResult,
  BuildResults,
  BuildWorkflow,
  CreatePolicyInput,
  Guardrail,
  GuardrailChanges,
  GuardrailInput,
  GuardrailSummary,
  Policy,
  PolicyDefinition,
  PolicyDefinitionInput,
  PolicySummary,
  SourceDocument,
  StartBuildInput,
  UpdatePolicyInput,
} from './safeguards-types';

export const GUARDRAILS_API_PATH = `${BEDROCK_API_PATH}/guardrails`;
export const POLICIES_API_PATH = `${BEDROCK_API_PATH}/automated-reasoning-policies`;

function guardrailPath(guardrailId: string): string {
  return `${GUARDRAILS_API_PATH}/${encodeURIComponent(guardrailId)}`;
}

function policyPath(policyId: string): string {
  return `${POLICIES_API_PATH}/${encodeURIComponent(policyId)}`;
}

function buildPath(policyId: string, workflowId: string): string {
  return `${policyPath(policyId)}/build-workflows/${encodeURIComponent(workflowId)}`;
}

export async function listGuardrails(): Promise<GuardrailSummary[]> {
  return (await request<{ guardrails: GuardrailSummary[] }>(GUARDRAILS_API_PATH)).guardrails;
}

/** Without a version, the working draft. */
export async function getGuardrail(guardrailId: string, version?: string): Promise<Guardrail> {
  const query = version ? `?version=${encodeURIComponent(version)}` : '';
  return (await request<{ guardrail: Guardrail }>(`${guardrailPath(guardrailId)}${query}`))
    .guardrail;
}

export async function createGuardrail(input: GuardrailInput): Promise<Guardrail> {
  const response = await request<{ guardrail: Guardrail }>(GUARDRAILS_API_PATH, {
    method: 'POST',
    body: input,
  });
  return response.guardrail;
}

/** Changes the fields of the working draft that the input names. */
export async function updateGuardrail(
  guardrailId: string,
  input: GuardrailChanges,
): Promise<Guardrail> {
  const response = await request<{ guardrail: Guardrail }>(guardrailPath(guardrailId), {
    method: 'PATCH',
    body: input,
  });
  return response.guardrail;
}

export function deleteGuardrail(guardrailId: string): Promise<void> {
  return request<void>(guardrailPath(guardrailId), { method: 'DELETE' });
}

export async function listGuardrailVersions(guardrailId: string): Promise<GuardrailSummary[]> {
  return (await request<{ versions: GuardrailSummary[] }>(`${guardrailPath(guardrailId)}/versions`))
    .versions;
}

export async function createGuardrailVersion(
  guardrailId: string,
  description: string,
): Promise<GuardrailSummary> {
  const response = await request<{ version: GuardrailSummary }>(
    `${guardrailPath(guardrailId)}/versions`,
    { method: 'POST', body: description ? { description } : {} },
  );
  return response.version;
}

export function deleteGuardrailVersion(guardrailId: string, version: string): Promise<void> {
  return request<void>(`${guardrailPath(guardrailId)}/versions/${encodeURIComponent(version)}`, {
    method: 'DELETE',
  });
}

export async function getGuardrailTags(guardrailId: string): Promise<Record<string, string>> {
  return (await request<{ tags: Record<string, string> }>(`${guardrailPath(guardrailId)}/tags`))
    .tags;
}

export function setGuardrailTags(guardrailId: string, input: SaveTagsInput): Promise<void> {
  return request<void>(`${guardrailPath(guardrailId)}/tags`, { method: 'PUT', body: input });
}

export async function applyGuardrail(
  guardrailId: string,
  input: ApplyGuardrailInput,
): Promise<ApplyGuardrailResult> {
  const response = await request<{ result: ApplyGuardrailResult }>(
    `${guardrailPath(guardrailId)}/apply`,
    { method: 'POST', body: input },
  );
  return response.result;
}

export async function listPolicies(): Promise<PolicySummary[]> {
  return (await request<{ policies: PolicySummary[] }>(POLICIES_API_PATH)).policies;
}

export async function getPolicy(policyId: string): Promise<Policy> {
  return (await request<{ policy: Policy }>(policyPath(policyId))).policy;
}

export async function createPolicy(input: CreatePolicyInput): Promise<Policy> {
  const response = await request<{ policy: Policy }>(POLICIES_API_PATH, {
    method: 'POST',
    body: input,
  });
  return response.policy;
}

export async function updatePolicy(policyId: string, input: UpdatePolicyInput): Promise<Policy> {
  const response = await request<{ policy: Policy }>(policyPath(policyId), {
    method: 'PATCH',
    body: input,
  });
  return response.policy;
}

/** Deletes with force: versions and build workflows go too. */
export function deletePolicy(policyId: string): Promise<void> {
  return request<void>(`${policyPath(policyId)}?force=true`, { method: 'DELETE' });
}

export async function getPolicyDefinition(policyId: string): Promise<PolicyDefinition> {
  return (await request<{ definition: PolicyDefinition }>(`${policyPath(policyId)}/definition`))
    .definition;
}

/** Refused when the stored definition is no longer `loaded`. */
export function updatePolicyDefinition(
  policyId: string,
  edit: { definition: PolicyDefinitionInput; loaded: PolicyDefinition },
): Promise<void> {
  return request<void>(`${policyPath(policyId)}/definition`, { method: 'PUT', body: edit });
}

export async function listBuildWorkflows(policyId: string): Promise<BuildWorkflow[]> {
  return (
    await request<{ buildWorkflows: BuildWorkflow[] }>(`${policyPath(policyId)}/build-workflows`)
  ).buildWorkflows;
}

export async function startBuildWorkflow(
  policyId: string,
  input: StartBuildInput,
): Promise<BuildWorkflow> {
  const response = await request<{ buildWorkflow: BuildWorkflow }>(
    `${policyPath(policyId)}/build-workflows`,
    { method: 'POST', body: input },
  );
  return response.buildWorkflow;
}

export async function getBuildWorkflow(
  policyId: string,
  workflowId: string,
): Promise<BuildWorkflow> {
  const response = await request<{ buildWorkflow: BuildWorkflow }>(buildPath(policyId, workflowId));
  return response.buildWorkflow;
}

export async function getBuildResults(policyId: string, workflowId: string): Promise<BuildResults> {
  const response = await request<{ results: BuildResults }>(
    `${buildPath(policyId, workflowId)}/results`,
  );
  return response.results;
}

export async function getSourceDocument(
  policyId: string,
  workflowId: string,
  assetId: string,
): Promise<SourceDocument> {
  const response = await request<{ document: SourceDocument }>(
    `${buildPath(policyId, workflowId)}/source-documents/${encodeURIComponent(assetId)}`,
  );
  return response.document;
}

/** Bedrock refuses the delete of a build that changed after `updatedAt`. */
export function deleteBuildWorkflow(
  policyId: string,
  build: Pick<BuildWorkflow, 'id' | 'updatedAt'>,
): Promise<void> {
  const query = new URLSearchParams({ updatedAt: build.updatedAt ?? '' });
  return request<void>(`${buildPath(policyId, build.id)}?${query}`, { method: 'DELETE' });
}

export function cancelBuildWorkflow(policyId: string, workflowId: string): Promise<void> {
  return request<void>(`${buildPath(policyId, workflowId)}/cancel`, { method: 'POST' });
}

export async function listPolicyVersions(policyId: string): Promise<Policy[]> {
  return (await request<{ versions: Policy[] }>(`${policyPath(policyId)}/versions`)).versions;
}

export async function createPolicyVersion(
  policyId: string,
  definitionHash: string,
): Promise<Policy> {
  const response = await request<{ version: Policy }>(`${policyPath(policyId)}/versions`, {
    method: 'POST',
    body: { definitionHash },
  });
  return response.version;
}

export async function getPolicyTags(policyId: string): Promise<Record<string, string>> {
  return (await request<{ tags: Record<string, string> }>(`${policyPath(policyId)}/tags`)).tags;
}

export function setPolicyTags(policyId: string, input: SaveTagsInput): Promise<void> {
  return request<void>(`${policyPath(policyId)}/tags`, { method: 'PUT', body: input });
}
