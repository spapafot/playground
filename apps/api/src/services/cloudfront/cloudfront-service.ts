import {
  type CloudFrontClient,
  type DistributionSummary,
  paginateListDistributions,
} from '@aws-sdk/client-cloudfront';

export interface DistributionDto {
  id: string;
  arn: string;
  /** The emulator answers at "127.0.0.1:<port>", not at a cloudfront.net name. */
  domainName: string;
  description: string | null;
  /** "InProgress" or "Deployed". */
  status: string;
  isEnabled: boolean;
}

export function toDistribution(distribution: DistributionSummary): DistributionDto {
  return {
    id: distribution.Id ?? '',
    arn: distribution.ARN ?? '',
    domainName: distribution.DomainName ?? '',
    description: distribution.Comment || null,
    status: distribution.Status ?? '',
    isEnabled: distribution.Enabled ?? false,
  };
}

export function createCloudFrontService(getClient: () => CloudFrontClient) {
  async function listDistributions(): Promise<DistributionDto[]> {
    const distributions: DistributionDto[] = [];
    for await (const page of paginateListDistributions({ client: getClient() }, {})) {
      distributions.push(...(page.DistributionList?.Items ?? []).map(toDistribution));
    }
    return distributions;
  }

  async function countDistributions(): Promise<number> {
    return (await listDistributions()).length;
  }

  return { listDistributions, countDistributions };
}

export type CloudFrontService = ReturnType<typeof createCloudFrontService>;
