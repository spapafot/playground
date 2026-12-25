import { ListAgentRuntimesCommand } from '@aws-sdk/client-bedrock-agentcore-control';
import {
  DescribeImagesCommand,
  DescribeRepositoriesCommand,
  type Repository,
} from '@aws-sdk/client-ecr';
import {
  DeleteRoleCommand,
  EntityAlreadyExistsException,
  GetRoleCommand,
  type IAMClient,
  PutRolePolicyCommand,
} from '@aws-sdk/client-iam';
import { ListBucketsCommand } from '@aws-sdk/client-s3';
import {
  createServiceRole as createSharedServiceRole,
  deletePlaygroundServiceRole,
  readServicePrincipals,
  type ServiceRole,
} from '../../shared/service-role.js';
import { withRollback } from '../../shared/with-rollback.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listHarnesses } from '../harness/harnesses-service.js';
import { parseS3Uri } from '../tools/tools-format.js';

export const AGENTCORE_SERVICE_PRINCIPAL = 'bedrock-agentcore.amazonaws.com';

/** Marks the roles that Playground made for AgentCore. */
const ROLE_DESCRIPTION = 'Created by Playground for Amazon Bedrock AgentCore';

/** The inline policy of a new browser execution role. */
export const RECORDING_WRITE_POLICY_NAME = 'AgentCoreBrowserRecordingWrite';

export interface S3BucketDto {
  name: string;
  createdAt: string | null;
}

/** One tagged image of an ECR repository, as an agent runtime's container URI. */
export interface ContainerImageDto {
  repositoryName: string;
  tag: string;
  /**
   * "<account>.dkr.ecr.<region>.amazonaws.com/<repository>:<tag>", the value CreateAgentRuntime
   * takes.
   */
  uri: string;
  pushedAt: string | null;
}

/**
 * Lets a browser's execution role write session recordings under the location. Since release
 * 1.0.1341 the emulator refuses a recording browser whose role lacks s3:PutObject there.
 */
function recordingWritePolicy(recordingS3Uri: string): string {
  const { bucket, prefix } = parseS3Uri(recordingS3Uri);
  return JSON.stringify({
    Version: '2012-10-17',
    Statement: [
      { Effect: 'Allow', Action: 's3:PutObject', Resource: `arn:aws:s3:::${bucket}/${prefix}*` },
    ],
  });
}

export interface ServiceRoleOptions {
  /** For a browser that records sessions: the role may write under this S3 location. */
  recordingS3Uri?: string;
}

/** POST /service-roles: created is false when a role of that name was made here before. */
export interface CreatedServiceRole {
  role: ServiceRole;
  created: boolean;
}

/**
 * The role of that name, when Playground made it for AgentCore. A form whose save failed after it
 * made the role sends the same name again, which must not end in "already exists".
 */
async function findOwnServiceRole(iam: IAMClient, roleName: string): Promise<ServiceRole | null> {
  const { Role: role } = await iam.send(new GetRoleCommand({ RoleName: roleName }));
  if (role?.Description !== ROLE_DESCRIPTION) return null;
  return {
    name: role.RoleName ?? roleName,
    arn: role.Arn ?? '',
    servicePrincipals: readServicePrincipals(role.AssumeRolePolicyDocument),
    createdAt: role.CreateDate?.toISOString() ?? null,
  };
}

/**
 * The console's "Create and use a new service role": a role AgentCore can assume. It carries a
 * permission policy only for what the emulator checks: writing a browser's session recordings.
 */
export async function createServiceRole(
  context: AgentCoreContext,
  roleName: string,
  { recordingS3Uri }: ServiceRoleOptions = {},
): Promise<CreatedServiceRole> {
  const iam = context.iam();
  const allowRecordings = async () => {
    if (!recordingS3Uri) return;
    await iam.send(
      new PutRolePolicyCommand({
        RoleName: roleName,
        PolicyName: RECORDING_WRITE_POLICY_NAME,
        PolicyDocument: recordingWritePolicy(recordingS3Uri),
      }),
    );
  };
  try {
    const role = await withRollback(async (onFailure) => {
      const newRole = await createSharedServiceRole(iam, {
        roleName,
        servicePrincipal: AGENTCORE_SERVICE_PRINCIPAL,
        description: ROLE_DESCRIPTION,
        policyName: RECORDING_WRITE_POLICY_NAME,
        statements: [],
      });
      onFailure(() => iam.send(new DeleteRoleCommand({ RoleName: roleName })));
      await allowRecordings();
      return newRole;
    });
    return { role, created: true };
  } catch (error) {
    if (!(error instanceof EntityAlreadyExistsException)) throw error;
    const role = await findOwnServiceRole(iam, roleName);
    if (!role) throw error;
    await allowRecordings();
    return { role, created: false };
  }
}

/** For a form whose save was refused after it made its role. Any other role is kept. */
export function deleteServiceRole(context: AgentCoreContext, roleName: string): Promise<void> {
  return deletePlaygroundServiceRole(context.iam(), roleName, ROLE_DESCRIPTION);
}

export async function listS3Buckets(context: AgentCoreContext): Promise<S3BucketDto[]> {
  const response = await context.s3().send(new ListBucketsCommand({}));
  return (response.Buckets ?? []).map((bucket) => ({
    name: bucket.Name ?? '',
    createdAt: bucket.CreationDate?.toISOString() ?? null,
  }));
}

/** arn:aws:ecr:<region>:<account>:repository/<name> */
const REPOSITORY_ARN_PATTERN = /^arn:aws[a-z-]*:ecr:([a-z0-9-]+):(\d{12}):repository\/(.+)$/;

/**
 * The Amazon ECR form of a repository URI, which CreateAgentRuntime takes. The emulator's own
 * repositoryUri had that form up to release 1.0.553; since 1.0.1111 it is its registry listener
 * ("127.0.0.1:9301/<name>"), so the URI is built from the repository ARN.
 */
export function ecrRepositoryUri(repository: Repository): string {
  const match = REPOSITORY_ARN_PATTERN.exec(repository.repositoryArn ?? '');
  if (!match) return repository.repositoryUri ?? repository.repositoryName ?? '';
  const [, region, account, name] = match;
  return `${account}.dkr.ecr.${region}.amazonaws.com/${name}`;
}

/** Every tagged image of every ECR repository; untagged images cannot be named in a URI. */
export async function listContainerImages(context: AgentCoreContext): Promise<ContainerImageDto[]> {
  const images: ContainerImageDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context.ecr().send(new DescribeRepositoriesCommand({ nextToken }));
    for (const repository of response.repositories ?? []) {
      const repositoryName = repository.repositoryName ?? '';
      let imagesToken: string | undefined;
      do {
        const described = await context
          .ecr()
          .send(new DescribeImagesCommand({ repositoryName, nextToken: imagesToken }));
        for (const image of described.imageDetails ?? []) {
          for (const tag of image.imageTags ?? []) {
            images.push({
              repositoryName,
              tag,
              uri: `${ecrRepositoryUri(repository)}:${tag}`,
              pushedAt: image.imagePushedAt?.toISOString() ?? null,
            });
          }
        }
        imagesToken = described.nextToken;
      } while (imagesToken);
    }
    nextToken = response.nextToken;
  } while (nextToken);
  return images;
}

/** The dashboard count: the agents deployed from an image or code, and the harnesses. */
export async function countAgents(context: AgentCoreContext): Promise<number> {
  let count = (await listHarnesses(context)).length;
  let nextToken: string | undefined;
  do {
    const response = await context.control().send(new ListAgentRuntimesCommand({ nextToken }));
    count += response.agentRuntimes?.length ?? 0;
    nextToken = response.nextToken;
  } while (nextToken);
  return count;
}
