import type { IAMClient } from '@aws-sdk/client-iam';
import {
  CreateS3TableIntegrationCommand,
  DeleteS3TableIntegrationCommand,
  GetS3TableIntegrationCommand,
  type GetS3TableIntegrationOutput,
  type ObservabilityAdminClient,
  paginateListS3TableIntegrations,
  SSEAlgorithm,
} from '@aws-sdk/client-observabilityadmin';
import { createServiceRole, deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { CloudwatchRequestError } from '../cloudwatch-errors.js';

/** The service that writes logs into the integration's tables, and so assumes its role. */
export const S3_TABLE_INTEGRATION_ROLE_PRINCIPAL = 'logs.amazonaws.com';
/** Marks the roles this form makes, so a failed create can delete only those. */
export const S3_TABLE_INTEGRATION_ROLE_DESCRIPTION =
  'Lets CloudWatch Logs write log events to the S3 table integration';
const S3_TABLE_INTEGRATION_ROLE_POLICY = 'PlaygroundS3TableIntegrationPolicy';
// The permission the AWS documentation gives the role, for the log groups of the account
const INTEGRATION_ACTIONS = ['logs:integrateWithS3Table'];
const ROLE_EXISTS_ERROR = 'EntityAlreadyExistsException';
/**
 * The name a taken role name is reported with. It is not a ValidationException, because the app's
 * error mapper answers 409 for one that says "already exists", and the form reads a 409 as the
 * account's one integration; an unknown name keeps the 400 it is given.
 */
export const ROLE_NAME_TAKEN_ERROR = 'RoleNameTakenException';
const NOT_FOUND_ERROR = 'ResourceNotFoundException';
const HTTP_BAD_REQUEST = 400;
const HTTP_CONFLICT = 409;

export type S3TableEncryptionAlgorithm = (typeof SSEAlgorithm)[keyof typeof SSEAlgorithm];

export interface S3TableIntegrationEncryption {
  /** AES256 (S3 managed keys) or aws:kms. */
  algorithm: S3TableEncryptionAlgorithm;
  /** The KMS key of aws:kms encryption; null for S3 managed keys. */
  kmsKeyArn: string | null;
}

export interface S3TableIntegration {
  arn: string;
  /** ACTIVE or DELETING. */
  status: string;
  roleArn: string;
  encryption: S3TableIntegrationEncryption;
  destinationTableBucketArn: string | null;
  created: string | null;
}

/** An existing role, or the name of a new role Playground creates for the integration. */
export type S3TableIntegrationRoleChoice = { roleArn: string } | { newRoleName: string };

export interface CreateS3TableIntegrationInput {
  role: S3TableIntegrationRoleChoice;
  encryption: S3TableIntegrationEncryption;
}

function toIntegration(output: GetS3TableIntegrationOutput): S3TableIntegration {
  return {
    arn: output.Arn ?? '',
    status: output.Status ?? '',
    roleArn: output.RoleArn ?? '',
    encryption: {
      algorithm: output.Encryption?.SseAlgorithm ?? SSEAlgorithm.SSE_S3,
      kmsKeyArn: output.Encryption?.KmsKeyArn ?? null,
    },
    destinationTableBucketArn: output.DestinationTableBucketArn ?? null,
    created:
      output.CreatedTimeStamp === undefined
        ? null
        : new Date(output.CreatedTimeStamp).toISOString(),
  };
}

function isErrorNamed(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/** Clean-up is best effort: the create's own error is the one to report. */
async function deleteCreatedRole(iam: IAMClient, roleName: string): Promise<void> {
  await deletePlaygroundServiceRole(iam, roleName, S3_TABLE_INTEGRATION_ROLE_DESCRIPTION).catch(
    () => undefined,
  );
}

/**
 * S3 table integrations of the CloudWatch observability admin API, named by their ARN: the API
 * gives an integration no name. An account has at most one in each Region.
 */
export function createS3TableIntegrationsService(
  getClient: () => ObservabilityAdminClient,
  getIamClient: () => IAMClient,
) {
  async function getIntegration(arn: string): Promise<S3TableIntegration> {
    return toIntegration(await getClient().send(new GetS3TableIntegrationCommand({ Arn: arn })));
  }

  async function listIntegrationArns(): Promise<string[]> {
    const arns: string[] = [];
    for await (const page of paginateListS3TableIntegrations({ client: getClient() }, {})) {
      arns.push(...(page.IntegrationSummaries ?? []).flatMap((summary) => summary.Arn ?? []));
    }
    return arns;
  }

  /** The role ARN to send, and the name of the role this call made, if it made one. */
  async function resolveRole(
    choice: S3TableIntegrationRoleChoice,
  ): Promise<{ roleArn: string; createdRoleName: string | null }> {
    if ('roleArn' in choice) return { roleArn: choice.roleArn, createdRoleName: null };
    const roleName = choice.newRoleName;
    try {
      const role = await createServiceRole(getIamClient(), {
        roleName,
        servicePrincipal: S3_TABLE_INTEGRATION_ROLE_PRINCIPAL,
        description: S3_TABLE_INTEGRATION_ROLE_DESCRIPTION,
        policyName: S3_TABLE_INTEGRATION_ROLE_POLICY,
        statements: [{ Effect: 'Allow', Action: INTEGRATION_ACTIONS, Resource: '*' }],
      });
      return { roleArn: role.arn, createdRoleName: roleName };
    } catch (error) {
      if (isErrorNamed(error, ROLE_EXISTS_ERROR)) {
        // A 409 would read as the account's one integration; the role name is the field to change
        throw new CloudwatchRequestError(
          ROLE_NAME_TAKEN_ERROR,
          `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
          HTTP_BAD_REQUEST,
        );
      }
      // The role exists when only its policy failed
      await deleteCreatedRole(getIamClient(), roleName);
      throw error;
    }
  }

  return {
    getIntegration,

    /** The list carries only ARN and status, so each integration is read for its details. */
    async listIntegrations(): Promise<S3TableIntegration[]> {
      const integrations: S3TableIntegration[] = [];
      for (const arn of await listIntegrationArns()) {
        try {
          integrations.push(await getIntegration(arn));
        } catch (error) {
          // Deleted between the list and the read
          if (!isErrorNamed(error, NOT_FOUND_ERROR)) throw error;
        }
      }
      return integrations;
    },

    async createIntegration(input: CreateS3TableIntegrationInput): Promise<S3TableIntegration> {
      // Checked before a new role is made, so a refused create leaves nothing behind
      if ((await listIntegrationArns()).length > 0) {
        throw new CloudwatchRequestError(
          'ConflictException',
          'This account already has an S3 table integration in this Region. Delete it to create another.',
          HTTP_CONFLICT,
        );
      }
      const { roleArn, createdRoleName } = await resolveRole(input.role);
      let arn: string;
      try {
        const output = await getClient().send(
          new CreateS3TableIntegrationCommand({
            RoleArn: roleArn,
            Encryption: {
              SseAlgorithm: input.encryption.algorithm,
              KmsKeyArn: input.encryption.kmsKeyArn ?? undefined,
            },
          }),
        );
        arn = output.Arn ?? '';
      } catch (error) {
        if (createdRoleName !== null) await deleteCreatedRole(getIamClient(), createdRoleName);
        throw error;
      }
      return getIntegration(arn);
    },

    async deleteIntegration(arn: string): Promise<void> {
      await getClient().send(new DeleteS3TableIntegrationCommand({ Arn: arn }));
    },
  };
}

export type S3TableIntegrationsService = ReturnType<typeof createS3TableIntegrationsService>;
