import {
  type _InstanceType,
  DescribeRegionsCommand,
  type EC2Client,
  paginateDescribeSpotPriceHistory,
  paginateGetSpotPlacementScores,
} from '@aws-sdk/client-ec2';
import { toIsoTime } from '../ec2-mappers.js';

const MS_PER_DAY = 86_400_000;
const VCPU_UNIT = 'vcpu';
const INSTANCE_UNIT = 'units';

export interface SpotPricePoint {
  availabilityZone: string;
  timestamp: string | null;
  /** USD per hour. */
  price: number;
}

export interface PlacementScoreInput {
  targetCapacity: number;
  inVcpus: boolean;
  instanceTypes: string[];
  regions: string[];
  perZone: boolean;
}

export interface SpotPlacementScore {
  region: string;
  /** Only when the scores were asked for per zone. */
  availabilityZoneId: string | null;
  /** 1 to 10; 10 means that the request is likely to succeed. */
  score: number;
}

export function createSpotPricingService(getClient: () => EC2Client) {
  return {
    async listPrices(
      instanceType: string,
      platform: string,
      days: number,
    ): Promise<SpotPricePoint[]> {
      const points: SpotPricePoint[] = [];
      const pages = paginateDescribeSpotPriceHistory(
        { client: getClient() },
        {
          InstanceTypes: [instanceType as _InstanceType],
          ProductDescriptions: [platform],
          StartTime: new Date(Date.now() - days * MS_PER_DAY),
        },
      );
      for await (const page of pages) {
        for (const price of page.SpotPriceHistory ?? []) {
          points.push({
            availabilityZone: price.AvailabilityZone ?? '',
            timestamp: toIsoTime(price.Timestamp),
            price: Number(price.SpotPrice),
          });
        }
      }
      return points;
    },

    async listRegions(): Promise<string[]> {
      const response = await getClient().send(new DescribeRegionsCommand({}));
      return (response.Regions ?? []).map((region) => region.RegionName ?? '').sort();
    },

    /** The best score first. */
    async scorePlacement(input: PlacementScoreInput): Promise<SpotPlacementScore[]> {
      const scores: SpotPlacementScore[] = [];
      const pages = paginateGetSpotPlacementScores(
        { client: getClient() },
        {
          TargetCapacity: input.targetCapacity,
          TargetCapacityUnitType: input.inVcpus ? VCPU_UNIT : INSTANCE_UNIT,
          InstanceTypes: input.instanceTypes,
          RegionNames: input.regions,
          SingleAvailabilityZone: input.perZone,
        },
      );
      for await (const page of pages) {
        for (const score of page.SpotPlacementScores ?? []) {
          scores.push({
            region: score.Region ?? '',
            availabilityZoneId: score.AvailabilityZoneId ?? null,
            score: score.Score ?? 0,
          });
        }
      }
      return scores.sort((first, second) => second.score - first.score);
    },
  };
}
