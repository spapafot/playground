import {
  CreateWorkloadIdentityCommand,
  DeleteWorkloadIdentityCommand,
  GetWorkloadIdentityCommand,
  type GetWorkloadIdentityResponse,
  ListWorkloadIdentitiesCommand,
  UpdateWorkloadIdentityCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { applyListEdit } from '../../shared/loaded-state.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, toIsoString } from '../identity-memory/identity-memory-format.js';
import { type TagMap, tagsOrNone } from '../shared/tags-service.js';

export interface WorkloadIdentitySummaryDto {
  name: string;
  arn: string;
}

export interface WorkloadIdentityDto extends WorkloadIdentitySummaryDto {
  /** Where an OAuth provider may send the user after the consent. */
  allowedReturnUrls: string[];
  createdAt: string | null;
  updatedAt: string | null;
}

export interface CreateWorkloadIdentityInput {
  name: string;
  allowedReturnUrls: string[];
  tags?: TagMap;
}

export interface UpdateWorkloadIdentityInput {
  allowedReturnUrls: string[];
  /** The list that the form was opened with: only what the user changed in it is saved. */
  loaded?: string[];
}

function toDto(response: GetWorkloadIdentityResponse): WorkloadIdentityDto {
  return {
    name: response.name ?? '',
    arn: response.workloadIdentityArn ?? '',
    allowedReturnUrls: listOf(response.allowedResourceOauth2ReturnUrls),
    createdAt: toIsoString(response.createdTime),
    updatedAt: toIsoString(response.lastUpdatedTime),
  };
}

export async function listWorkloadIdentities(
  context: AgentCoreContext,
): Promise<WorkloadIdentitySummaryDto[]> {
  const identities: WorkloadIdentitySummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListWorkloadIdentitiesCommand({ nextToken }));
    for (const { name, workloadIdentityArn } of listOf(response.workloadIdentities)) {
      identities.push({ name: name ?? '', arn: workloadIdentityArn ?? '' });
    }
    nextToken = response.nextToken;
  } while (nextToken);
  return identities;
}

export async function getWorkloadIdentity(
  context: AgentCoreContext,
  name: string,
): Promise<WorkloadIdentityDto> {
  return toDto(await context.control().send(new GetWorkloadIdentityCommand({ name })));
}

export async function createWorkloadIdentity(
  context: AgentCoreContext,
  input: CreateWorkloadIdentityInput,
): Promise<WorkloadIdentityDto> {
  await context.control().send(
    new CreateWorkloadIdentityCommand({
      name: input.name,
      allowedResourceOauth2ReturnUrls: input.allowedReturnUrls,
      tags: tagsOrNone(input.tags),
    }),
  );
  return getWorkloadIdentity(context, input.name);
}

/** UpdateWorkloadIdentity replaces the whole list of return URLs. */
export async function updateWorkloadIdentity(
  context: AgentCoreContext,
  name: string,
  { allowedReturnUrls, loaded }: UpdateWorkloadIdentityInput,
): Promise<WorkloadIdentityDto> {
  const current = await getWorkloadIdentity(context, name);
  await context.control().send(
    new UpdateWorkloadIdentityCommand({
      name,
      allowedResourceOauth2ReturnUrls: loaded
        ? applyListEdit(current.allowedReturnUrls, loaded, allowedReturnUrls)
        : allowedReturnUrls,
    }),
  );
  return getWorkloadIdentity(context, name);
}

export async function deleteWorkloadIdentity(
  context: AgentCoreContext,
  name: string,
): Promise<void> {
  await context.control().send(new DeleteWorkloadIdentityCommand({ name }));
}
