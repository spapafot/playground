import {
  type FoundationModelSummary,
  type InferenceProfileSummary,
  ListFoundationModelsCommand,
  ListInferenceProfilesCommand,
} from '@aws-sdk/client-bedrock';
import { ListKnowledgeBasesCommand } from '@aws-sdk/client-bedrock-agent';
import {
  CreateRoleCommand,
  GetRoleCommand,
  ListRolesCommand,
  PutRolePolicyCommand,
  type Role,
} from '@aws-sdk/client-iam';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import { deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { withRollback } from '../../shared/with-rollback.js';
import type { BedrockContext } from '../bedrock-context.js';

export const BEDROCK_SERVICE_PRINCIPAL = 'bedrock.amazonaws.com';

export interface FoundationModelDto {
  modelId: string;
  modelArn: string;
  modelName: string;
  providerName: string;
  inputModalities: string[];
  outputModalities: string[];
  responseStreamingSupported: boolean | null;
  customizationsSupported: string[];
  inferenceTypesSupported: string[];
  lifecycleStatus: string | null;
}

export interface SystemInferenceProfileDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  /** The foundation model ARNs the profile routes to, one per Region. */
  modelArns: string[];
}

/** What the "Select model" modal offers: models, and the system profiles that serve them. */
export interface ModelOptionsDto {
  models: FoundationModelDto[];
  inferenceProfiles: SystemInferenceProfileDto[];
}

export interface ServiceRoleDto {
  name: string;
  arn: string;
  /** The services the trust policy lets assume the role, for example bedrock.amazonaws.com. */
  servicePrincipals: string[];
  createdAt: string | null;
}

export interface S3BucketDto {
  name: string;
  createdAt: string | null;
}

export function toFoundationModelDto(model: FoundationModelSummary): FoundationModelDto {
  return {
    modelId: model.modelId ?? '',
    modelArn: model.modelArn ?? '',
    modelName: model.modelName ?? model.modelId ?? '',
    providerName: model.providerName ?? '',
    inputModalities: model.inputModalities ?? [],
    outputModalities: model.outputModalities ?? [],
    responseStreamingSupported: model.responseStreamingSupported ?? null,
    customizationsSupported: model.customizationsSupported ?? [],
    inferenceTypesSupported: model.inferenceTypesSupported ?? [],
    lifecycleStatus: model.modelLifecycle?.status ?? null,
  };
}

export function toSystemInferenceProfileDto(
  profile: InferenceProfileSummary,
): SystemInferenceProfileDto {
  return {
    id: profile.inferenceProfileId ?? '',
    arn: profile.inferenceProfileArn ?? '',
    name: profile.inferenceProfileName ?? profile.inferenceProfileId ?? '',
    description: profile.description ?? null,
    status: profile.status ?? null,
    modelArns: (profile.models ?? []).flatMap((model) => (model.modelArn ? [model.modelArn] : [])),
  };
}

/** ListFoundationModels has no paging: the emulator returns the whole catalog at once. */
export async function listFoundationModels(context: BedrockContext): Promise<FoundationModelDto[]> {
  const response = await context.bedrock().send(new ListFoundationModelsCommand({}));
  return (response.modelSummaries ?? []).map(toFoundationModelDto);
}

export async function listSystemInferenceProfiles(
  context: BedrockContext,
): Promise<SystemInferenceProfileDto[]> {
  const profiles: SystemInferenceProfileDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .bedrock()
      .send(new ListInferenceProfilesCommand({ typeEquals: 'SYSTEM_DEFINED', nextToken }));
    profiles.push(...(response.inferenceProfileSummaries ?? []).map(toSystemInferenceProfileDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return profiles;
}

export async function getModelOptions(context: BedrockContext): Promise<ModelOptionsDto> {
  const [models, inferenceProfiles] = await Promise.all([
    listFoundationModels(context),
    listSystemInferenceProfiles(context),
  ]);
  return { models, inferenceProfiles };
}

interface TrustStatement {
  Principal?: { Service?: string | string[] } | string;
}

/** IAM returns trust policies URL-encoded; a policy that cannot be read trusts no service. */
export function readServicePrincipals(encodedPolicy: string | undefined): string[] {
  if (!encodedPolicy) return [];
  try {
    const policy = JSON.parse(decodeURIComponent(encodedPolicy)) as {
      Statement?: TrustStatement | TrustStatement[];
    };
    const statements = Array.isArray(policy.Statement) ? policy.Statement : [policy.Statement];
    return statements.flatMap((statement) => {
      const principal = statement?.Principal;
      if (typeof principal !== 'object' || principal === null) return [];
      const service = principal.Service;
      if (service === undefined) return [];
      return Array.isArray(service) ? service : [service];
    });
  } catch {
    return [];
  }
}

function toServiceRoleDto(role: Role): ServiceRoleDto {
  return {
    name: role.RoleName ?? '',
    arn: role.Arn ?? '',
    servicePrincipals: readServicePrincipals(role.AssumeRolePolicyDocument),
    createdAt: role.CreateDate?.toISOString() ?? null,
  };
}

export async function listServiceRoles(context: BedrockContext): Promise<ServiceRoleDto[]> {
  const roles: ServiceRoleDto[] = [];
  let marker: string | undefined;
  do {
    const response = await context.iam().send(new ListRolesCommand({ Marker: marker }));
    roles.push(...(response.Roles ?? []).map(toServiceRoleDto));
    marker = response.IsTruncated ? response.Marker : undefined;
  } while (marker);
  return roles;
}

export interface CreateServiceRoleInput {
  roleName: string;
  servicePrincipal: string;
  /** The OpenSearch Serverless collection that the role has to read and write. */
  collectionArn?: string;
}

/** Marks the roles that Playground made, so that nothing else can be deleted through it. */
const ROLE_DESCRIPTION = 'Created by Playground for Amazon Bedrock';
const COLLECTION_POLICY_PREFIX = 'AmazonBedrockOSSPolicyForKnowledgeBase_';

export interface CreatedServiceRoleDto {
  role: ServiceRoleDto;
  /** False for a role that was there already. A form must not delete that one. */
  created: boolean;
}

/** The role of that name, when Playground made it for the same service. */
async function findOwnServiceRole(
  context: BedrockContext,
  { roleName, servicePrincipal }: CreateServiceRoleInput,
): Promise<ServiceRoleDto | null> {
  const { Role: role } = await context.iam().send(new GetRoleCommand({ RoleName: roleName }));
  if (role?.Description !== ROLE_DESCRIPTION) return null;
  const existing = toServiceRoleDto(role);
  return existing.servicePrincipals.includes(servicePrincipal) ? existing : null;
}

/** One policy for each collection, so a role that is used again keeps its other collections. */
async function allowCollection(
  context: BedrockContext,
  roleName: string,
  collectionArn: string,
): Promise<void> {
  const collectionId = collectionArn.slice(collectionArn.lastIndexOf('/') + 1);
  const policy = {
    Version: '2012-10-17',
    Statement: [{ Effect: 'Allow', Action: ['aoss:APIAccessAll'], Resource: [collectionArn] }],
  };
  await context.iam().send(
    new PutRolePolicyCommand({
      RoleName: roleName,
      PolicyName: `${COLLECTION_POLICY_PREFIX}${collectionId}`,
      PolicyDocument: JSON.stringify(policy),
    }),
  );
}

/**
 * The console's "Create and use a new service role": a role the given service can assume. The
 * emulator does not evaluate policies like AWS, so the only permission that the role gets is the
 * access to a collection.
 *
 * A form keeps its new role when the answer to its save was lost, and sends the same name again
 * with the next save. That gets the role that is there.
 */
export function createServiceRole(
  context: BedrockContext,
  input: CreateServiceRoleInput,
): Promise<CreatedServiceRoleDto> {
  const { roleName, collectionArn } = input;
  return withRollback(async (onFailure) => {
    const result = await createOrFindServiceRole(context, input);
    if (result.created) onFailure(() => deleteServiceRole(context, roleName));
    if (collectionArn) await allowCollection(context, roleName, collectionArn);
    return result;
  });
}

async function createOrFindServiceRole(
  context: BedrockContext,
  input: CreateServiceRoleInput,
): Promise<CreatedServiceRoleDto> {
  try {
    return { role: await createNewServiceRole(context, input), created: true };
  } catch (error) {
    if (!(error instanceof Error) || error.name !== 'EntityAlreadyExistsException') throw error;
    const role = await findOwnServiceRole(context, input);
    if (!role) throw error;
    return { role, created: false };
  }
}

async function createNewServiceRole(
  context: BedrockContext,
  input: CreateServiceRoleInput,
): Promise<ServiceRoleDto> {
  const trustPolicy = {
    Version: '2012-10-17',
    Statement: [
      {
        Effect: 'Allow',
        Principal: { Service: input.servicePrincipal },
        Action: 'sts:AssumeRole',
      },
    ],
  };
  const response = await context.iam().send(
    new CreateRoleCommand({
      RoleName: input.roleName,
      AssumeRolePolicyDocument: JSON.stringify(trustPolicy),
      Description: ROLE_DESCRIPTION,
    }),
  );
  return {
    name: response.Role?.RoleName ?? input.roleName,
    arn: response.Role?.Arn ?? '',
    servicePrincipals: [input.servicePrincipal],
    createdAt: response.Role?.CreateDate?.toISOString() ?? null,
  };
}

/** For a form that is refused after it made its role. A role of somebody else is kept. */
export function deleteServiceRole(context: BedrockContext, roleName: string): Promise<void> {
  return deletePlaygroundServiceRole(context.iam(), roleName, ROLE_DESCRIPTION);
}

export async function listS3Buckets(context: BedrockContext): Promise<S3BucketDto[]> {
  const response = await context.s3().send(new ListBucketsCommand({}));
  return (response.Buckets ?? []).map((bucket) => ({
    name: bucket.Name ?? '',
    createdAt: bucket.CreationDate?.toISOString() ?? null,
  }));
}

/** The dashboard count. */
export async function countKnowledgeBases(context: BedrockContext): Promise<number> {
  let count = 0;
  let nextToken: string | undefined;
  do {
    const response = await context.agent().send(new ListKnowledgeBasesCommand({ nextToken }));
    count += response.knowledgeBaseSummaries?.length ?? 0;
    nextToken = response.nextToken;
  } while (nextToken);
  return count;
}
