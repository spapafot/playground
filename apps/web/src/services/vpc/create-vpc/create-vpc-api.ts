import { useMutation, useQueryClient, type UseMutationResult } from '@tanstack/react-query';

import { request, type ApiError } from '../../../api/client';
import { ec2QueryKeys } from '../../ec2/ec2-query-keys';
import type { Ec2Tag } from '../../ec2/shared/ec2-shared-types';
import { invalidateVpcAreas, VPC_QUERY_AREAS } from '../vpc-query-keys';
import type { VpcDetail } from '../vpcs/vpcs-types';

export type Tenancy = 'default' | 'dedicated';
export type EncryptionControlChoice = 'none' | 'monitor' | 'enforce';

/** POST /api/vpc/vpcs ("VPC only"). */
export interface CreateVpcRequest {
  name?: string;
  cidrBlock: string;
  amazonProvidedIpv6CidrBlock: boolean;
  tenancy: Tenancy;
  encryptionControl: EncryptionControlChoice;
  tags: Ec2Tag[];
}

/** POST /api/vpc/vpc-workflows ("VPC and more"). */
export interface VpcWorkflowRequest {
  namePrefix: string | null;
  cidrBlock: string;
  tenancy: Tenancy;
  encryptionControl: EncryptionControlChoice;
  availabilityZones: string[];
  publicSubnetCidrs: string[];
  privateSubnetCidrs: string[];
  natGateways: 'none' | 'zonal';
  vpcEndpoints: 'none' | 's3-gateway';
  ipv6: 'none' | 'amazon';
  egressOnlyInternetGateway: boolean;
  dnsHostnames: boolean;
  dnsResolution: boolean;
  tags: Ec2Tag[];
}

export type WorkflowStepStatus = 'complete' | 'failed' | 'not-started';

export interface WorkflowStep {
  label: string;
  resourceId?: string;
  status: WorkflowStepStatus;
  error?: string;
}

export interface VpcWorkflowResult {
  vpcId: string | null;
  status: 'complete' | 'failed';
  steps: WorkflowStep[];
}

export const createVpcApi = {
  createVpc: async (input: CreateVpcRequest): Promise<VpcDetail> =>
    (await request<{ vpc: VpcDetail }>('/vpc/vpcs', { method: 'POST', body: input })).vpc,

  runWorkflow: async (input: VpcWorkflowRequest): Promise<VpcWorkflowResult> =>
    (
      await request<{ workflow: VpcWorkflowResult }>('/vpc/vpc-workflows', {
        method: 'POST',
        body: input,
      })
    ).workflow,
};

export function useCreateVpc(): UseMutationResult<VpcDetail, ApiError, CreateVpcRequest> {
  const queryClient = useQueryClient();
  return useMutation<VpcDetail, ApiError, CreateVpcRequest>({
    mutationFn: createVpcApi.createVpc,
    onSuccess: () => invalidateVpcAreas(queryClient, VPC_QUERY_AREAS),
  });
}

/** A run that stops halfway still created resources, so every outcome refreshes the lists. */
export function useRunVpcWorkflow(): UseMutationResult<
  VpcWorkflowResult,
  ApiError,
  VpcWorkflowRequest
> {
  const queryClient = useQueryClient();
  return useMutation<VpcWorkflowResult, ApiError, VpcWorkflowRequest>({
    mutationFn: createVpcApi.runWorkflow,
    onSettled: async () => {
      await Promise.all([
        invalidateVpcAreas(queryClient, VPC_QUERY_AREAS),
        // The NAT gateways' Elastic IPs show on EC2's Elastic IPs page
        queryClient.invalidateQueries({ queryKey: ec2QueryKeys.area('elastic-ips') }),
      ]);
    },
  });
}
