import type { NetworkConfiguration } from '@aws-sdk/client-bedrock-agentcore-control';
import { z } from 'zod';

const MAX_NETWORK_IDS = 16;

export interface VpcDto {
  subnetIds: string[];
  securityGroupIds: string[];
}

export type NetworkInput = { mode: 'PUBLIC' } | ({ mode: 'VPC' } & VpcDto);

/** 1 to 16 subnets or security groups. */
export const networkIdsSchema = z.array(z.string().min(1)).min(1).max(MAX_NETWORK_IDS);

export const networkSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('PUBLIC') }),
  z.object({
    mode: z.literal('VPC'),
    subnetIds: networkIdsSchema,
    securityGroupIds: networkIdsSchema,
  }),
]);

export function toVpcDto(network: NetworkConfiguration | undefined): VpcDto | null {
  const vpc = network?.networkModeConfig;
  if (!vpc) return null;
  return { subnetIds: vpc.subnets ?? [], securityGroupIds: vpc.securityGroups ?? [] };
}

/** `stored` keeps the settings of the VPC that Playground does not have. */
export function toNetworkConfiguration(
  network: NetworkInput,
  stored?: NetworkConfiguration,
): NetworkConfiguration {
  if (network.mode === 'PUBLIC') return { networkMode: 'PUBLIC' };
  return {
    networkMode: 'VPC',
    networkModeConfig: {
      ...stored?.networkModeConfig,
      subnets: network.subnetIds,
      securityGroups: network.securityGroupIds,
    },
  };
}
