import {
  CreateSecretCommand,
  DescribeSecretCommand,
  paginateListSecrets,
  type SecretListEntry,
  type Tag,
} from '@aws-sdk/client-secrets-manager';
import type { RdsContext } from '../rds-context.js';
import { toIsoString } from '../shared/rds-dtos.js';

// The emulator's ListSecrets page limit, as AWS
const SECRETS_PAGE_SIZE = 100;
/** The tags RDS puts on the master user secrets it manages (ManageMasterUserPassword). */
const PRIMARY_RESOURCE_TAGS = ['aws:rds:primaryDBClusterArn', 'aws:rds:primaryDBInstanceArn'];

/** A Secrets Manager secret as the query editor and the proxy form offer it. */
export interface SecretDto {
  arn: string;
  name: string;
  description: string | null;
  /** "rds" for the master user secrets RDS manages. */
  owningService: string | null;
  /** The DB instance or cluster whose master user secret this is (RDS-managed secrets only). */
  primaryResourceArn: string | null;
  createdAt: string | null;
}

function tagValue(tags: Tag[] | undefined, keys: readonly string[]): string | null {
  return tags?.find((tag) => tag.Key !== undefined && keys.includes(tag.Key))?.Value ?? null;
}

export function toSecretDto(secret: SecretListEntry): SecretDto {
  return {
    arn: secret.ARN ?? '',
    name: secret.Name ?? '',
    description: secret.Description ?? null,
    owningService: secret.OwningService ?? null,
    primaryResourceArn: tagValue(secret.Tags, PRIMARY_RESOURCE_TAGS),
    createdAt: toIsoString(secret.CreatedDate),
  };
}

export async function listSecrets(context: RdsContext): Promise<SecretDto[]> {
  const secrets: SecretDto[] = [];
  const pages = paginateListSecrets(
    { client: context.secretsManager() },
    { MaxResults: SECRETS_PAGE_SIZE },
  );
  for await (const page of pages) {
    secrets.push(...(page.SecretList ?? []).map(toSecretDto));
  }
  return secrets.sort((left, right) => left.name.localeCompare(right.name));
}

export interface CreateCredentialsSecretInput {
  name: string;
  description: string;
  /** Stored as the secret's JSON value. */
  value: Record<string, string | number>;
}

export async function createCredentialsSecret(
  context: RdsContext,
  input: CreateCredentialsSecretInput,
): Promise<SecretDto> {
  const created = await context.secretsManager().send(
    new CreateSecretCommand({
      Name: input.name,
      Description: input.description,
      SecretString: JSON.stringify(input.value),
    }),
  );
  const described = await context
    .secretsManager()
    .send(new DescribeSecretCommand({ SecretId: created.ARN }));
  return toSecretDto({ ...described, ARN: created.ARN, Name: created.Name });
}
