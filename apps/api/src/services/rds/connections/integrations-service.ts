import {
  CreateIntegrationCommand,
  DeleteIntegrationCommand,
  DescribeIntegrationsCommand,
  type Integration,
  ModifyIntegrationCommand,
  paginateDescribeIntegrations,
} from '@aws-sdk/client-rds';
import { assertLoadedState } from '../../shared/loaded-state.js';
import type { RdsContext } from '../rds-context.js';
import { type TagDto, toIsoString, toTagDtos } from '../shared/rds-dtos.js';

const MAX_RECORDS = 100;

export interface IntegrationDto {
  name: string;
  arn: string;
  status: string;
  description: string | null;
  sourceArn: string | null;
  targetArn: string | null;
  createdAt: string | null;
  dataFilter: string | null;
  /** Null for the AWS owned key, which RDS uses when nobody chose one. */
  kmsKeyId: string | null;
  encryptionContext: Record<string, string>;
  errors: { code: string | null; message: string | null }[];
  tags: TagDto[];
}

export function toIntegrationDto(integration: Integration): IntegrationDto {
  return {
    name: integration.IntegrationName ?? '',
    arn: integration.IntegrationArn ?? '',
    status: integration.Status ?? 'unknown',
    description: integration.Description || null,
    sourceArn: integration.SourceArn ?? null,
    targetArn: integration.TargetArn ?? null,
    createdAt: toIsoString(integration.CreateTime),
    dataFilter: integration.DataFilter || null,
    kmsKeyId: integration.KMSKeyId ?? null,
    encryptionContext: integration.AdditionalEncryptionContext ?? {},
    errors: (integration.Errors ?? []).map((error) => ({
      code: error.ErrorCode ?? null,
      message: error.ErrorMessage ?? null,
    })),
    tags: toTagDtos(integration.Tags),
  };
}

export async function listIntegrations(context: RdsContext): Promise<IntegrationDto[]> {
  const integrations: IntegrationDto[] = [];
  const pages = paginateDescribeIntegrations(
    { client: context.rds() },
    { MaxRecords: MAX_RECORDS },
  );
  for await (const page of pages) {
    integrations.push(...(page.Integrations ?? []).map(toIntegrationDto));
  }
  return integrations;
}

/** Takes the name or the ARN; throws IntegrationNotFoundFault (404) for a missing one. */
export async function getIntegration(context: RdsContext, name: string): Promise<IntegrationDto> {
  const result = await context
    .rds()
    .send(new DescribeIntegrationsCommand({ IntegrationIdentifier: name }));
  const integration = result.Integrations?.[0];
  if (!integration) {
    throw Object.assign(new Error(`Integration ${name} could not be found.`), {
      name: 'IntegrationNotFoundFault',
      $metadata: { httpStatusCode: 404 },
    });
  }
  return toIntegrationDto(integration);
}

export interface CreateIntegrationInput {
  name: string;
  description?: string;
  sourceArn: string;
  targetArn: string;
  dataFilter?: string;
  /** A customer managed key in place of the AWS owned one; it can't be changed later. */
  kmsKeyId?: string;
  /** RDS takes it only together with a key. */
  encryptionContext?: Record<string, string>;
  tags: TagDto[];
}

export async function createIntegration(
  context: RdsContext,
  input: CreateIntegrationInput,
): Promise<IntegrationDto> {
  const result = await context.rds().send(
    new CreateIntegrationCommand({
      IntegrationName: input.name,
      Description: input.description || undefined,
      SourceArn: input.sourceArn,
      TargetArn: input.targetArn,
      DataFilter: input.dataFilter || undefined,
      KMSKeyId: input.kmsKeyId,
      AdditionalEncryptionContext: input.encryptionContext,
      Tags: input.tags.map((tag) => ({ Key: tag.key, Value: tag.value })),
    }),
  );
  return toIntegrationDto(result);
}

export interface ModifyIntegrationInput {
  newName?: string;
  description?: string;
  /** All filters in one text, which RDS replaces as a whole. */
  dataFilter?: string;
  /** What the form was opened with. */
  loaded?: { dataFilter: string | null };
}

export async function modifyIntegration(
  context: RdsContext,
  name: string,
  { loaded, ...input }: ModifyIntegrationInput,
): Promise<IntegrationDto> {
  if (loaded && input.dataFilter !== undefined) {
    const { dataFilter } = await getIntegration(context, name);
    assertLoadedState(`The data filter of ${name}`, loaded.dataFilter, dataFilter);
  }
  const result = await context.rds().send(
    new ModifyIntegrationCommand({
      IntegrationIdentifier: name,
      IntegrationName: input.newName,
      Description: input.description,
      DataFilter: input.dataFilter,
    }),
  );
  return toIntegrationDto(result);
}

export async function deleteIntegration(context: RdsContext, name: string): Promise<void> {
  await context.rds().send(new DeleteIntegrationCommand({ IntegrationIdentifier: name }));
}
