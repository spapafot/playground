import { randomUUID } from 'node:crypto';
import {
  type CloudFrontClient,
  CreateInvalidationCommand,
  GetInvalidationCommand,
  type Invalidation,
  paginateListInvalidations,
} from '@aws-sdk/client-cloudfront';

export interface InvalidationSummaryDto {
  id: string;
  /** "InProgress" or "Completed". */
  status: string;
  /** ISO 8601. */
  createdAt: string | null;
}

export interface InvalidationDto extends InvalidationSummaryDto {
  paths: string[];
}

function toInvalidation(invalidation: Invalidation | undefined): InvalidationDto {
  return {
    id: invalidation?.Id ?? '',
    status: invalidation?.Status ?? '',
    createdAt: invalidation?.CreateTime?.toISOString() ?? null,
    paths: invalidation?.InvalidationBatch?.Paths?.Items ?? [],
  };
}

export function createInvalidationsService(getClient: () => CloudFrontClient) {
  async function listInvalidations(distributionId: string): Promise<InvalidationSummaryDto[]> {
    const invalidations: InvalidationSummaryDto[] = [];
    for await (const page of paginateListInvalidations(
      { client: getClient() },
      { DistributionId: distributionId },
    )) {
      invalidations.push(
        ...(page.InvalidationList?.Items ?? []).map((item) => ({
          id: item.Id ?? '',
          status: item.Status ?? '',
          createdAt: item.CreateTime?.toISOString() ?? null,
        })),
      );
    }
    return invalidations;
  }

  async function getInvalidation(distributionId: string, id: string): Promise<InvalidationDto> {
    const { Invalidation: invalidation } = await getClient().send(
      new GetInvalidationCommand({ DistributionId: distributionId, Id: id }),
    );
    return toInvalidation(invalidation);
  }

  async function createInvalidation(
    distributionId: string,
    paths: string[],
  ): Promise<InvalidationDto> {
    const { Invalidation: invalidation } = await getClient().send(
      new CreateInvalidationCommand({
        DistributionId: distributionId,
        InvalidationBatch: {
          CallerReference: randomUUID(),
          Paths: { Quantity: paths.length, Items: paths },
        },
      }),
    );
    return toInvalidation(invalidation);
  }

  return { listInvalidations, getInvalidation, createInvalidation };
}

export type InvalidationsService = ReturnType<typeof createInvalidationsService>;
