import {
  AllocateAddressCommand,
  AssociateRouteTableCommand,
  AttachInternetGatewayCommand,
  CreateEgressOnlyInternetGatewayCommand,
  CreateInternetGatewayCommand,
  CreateNatGatewayCommand,
  CreateRouteCommand,
  CreateRouteTableCommand,
  CreateSubnetCommand,
  CreateVpcCommand,
  CreateVpcEndpointCommand,
  DescribeNatGatewaysCommand,
  DescribeRouteTablesCommand,
  DescribeVpcsCommand,
  type EC2Client,
  ModifyVpcAttributeCommand,
} from '@aws-sdk/client-ec2';
import { toApiError } from '../../../emulator/errors.js';
import type { Ec2Tag } from '../../ec2/ec2-mappers.js';
import { VpcRequestError } from '../vpc-errors.js';
import { createEncryptionControl } from '../encryption-controls/encryption-controls-service.js';
import { toTagSpecifications } from '../vpcs/vpcs-service.js';
import { waitUntil, type WaitOptions } from '../vpcs/wait.js';
import { nthIpv6Subnet } from './workflow-cidr.js';
import {
  buildWorkflowPlan,
  type PlannedStep,
  type RouteTarget,
  type VpcWorkflowInput,
  type WorkflowAction,
} from './workflow-plan.js';

const AVAILABLE_STATE = 'available';
const ASSOCIATED_STATE = 'associated';
const FAILED_STATE = 'failed';
const HTTP_CONFLICT = 409;

export type WorkflowStepStatus = 'complete' | 'failed' | 'not-started';

export interface WorkflowStepResult {
  label: string;
  resourceId?: string;
  status: WorkflowStepStatus;
  error?: string;
}

export interface WorkflowResult {
  /** Null only when the run stopped before the VPC existed. */
  vpcId: string | null;
  status: 'complete' | 'failed';
  steps: WorkflowStepResult[];
}

/** The IDs the steps have created so far, by the plan's keys. */
class CreatedResources {
  vpcId: string | null = null;
  internetGatewayId: string | null = null;
  egressOnlyInternetGatewayId: string | null = null;
  ipv6CidrBlock: string | null = null;
  readonly natGatewayIds: string[] = [];
  readonly routeTableIds: string[] = [];
  private readonly byKey = new Map<string, string>();

  set(key: string, id: string): string {
    this.byKey.set(key, id);
    return id;
  }

  get(key: string): string {
    const id = this.byKey.get(key);
    if (!id) throw new Error(`The workflow has no resource "${key}" yet.`);
    return id;
  }

  requireVpcId(): string {
    if (!this.vpcId) throw new Error('The workflow has not created the VPC yet.');
    return this.vpcId;
  }

  requireEgressOnlyInternetGatewayId(): string {
    if (!this.egressOnlyInternetGatewayId) {
      throw new Error('The workflow has no egress-only internet gateway yet.');
    }
    return this.egressOnlyInternetGatewayId;
  }

  requireIpv6CidrBlock(): string {
    if (!this.ipv6CidrBlock) throw new Error('The VPC has no IPv6 CIDR block yet.');
    return this.ipv6CidrBlock;
  }

  requireInternetGatewayId(): string {
    if (!this.internetGatewayId) throw new Error('The workflow has no internet gateway yet.');
    return this.internetGatewayId;
  }
}

interface StepContext {
  client: EC2Client;
  input: VpcWorkflowInput;
  created: CreatedResources;
  tags: readonly Ec2Tag[];
  waitOptions: WaitOptions;
}

/** Waits for the VPC and, when it gets one, for its IPv6 block, which the subnets divide. */
async function waitForVpc(context: StepContext, vpcId: string): Promise<void> {
  await waitUntil(
    async () => {
      const output = await context.client.send(new DescribeVpcsCommand({ VpcIds: [vpcId] }));
      const vpc = output.Vpcs?.[0];
      if (vpc?.State !== AVAILABLE_STATE) return false;
      if (context.input.ipv6 === 'none') return true;
      const block = (vpc.Ipv6CidrBlockAssociationSet ?? []).find(
        (association) => association.Ipv6CidrBlockState?.State === ASSOCIATED_STATE,
      );
      context.created.ipv6CidrBlock = block?.Ipv6CidrBlock ?? null;
      return context.created.ipv6CidrBlock !== null;
    },
    `${vpcId} to become available`,
    context.waitOptions,
  );
}

async function waitForNatGateways(context: StepContext): Promise<void> {
  const natGatewayIds = context.created.natGatewayIds;
  await waitUntil(
    async () => {
      const output = await context.client.send(
        new DescribeNatGatewaysCommand({ NatGatewayIds: natGatewayIds }),
      );
      const gateways = output.NatGateways ?? [];
      const failed = gateways.find((gateway) => gateway.State === FAILED_STATE);
      if (failed) {
        throw new VpcRequestError(
          failed.FailureCode ?? 'NatGatewayFailed',
          failed.FailureMessage ?? `The NAT gateway ${failed.NatGatewayId ?? ''} failed.`,
          HTTP_CONFLICT,
        );
      }
      return (
        gateways.length === natGatewayIds.length &&
        gateways.every((gateway) => gateway.State === AVAILABLE_STATE)
      );
    },
    'the NAT gateways to become available',
    context.waitOptions,
  );
}

async function s3ServiceName(client: EC2Client): Promise<string> {
  return `com.amazonaws.${await client.config.region()}.s3`;
}

function notStarted(step: PlannedStep): WorkflowStepResult {
  return { label: step.label, status: 'not-started' };
}

function routeTargetInput(created: CreatedResources, target: RouteTarget) {
  switch (target.kind) {
    case 'internet-gateway':
      return { GatewayId: created.requireInternetGatewayId() };
    case 'egress-only-internet-gateway':
      return { EgressOnlyInternetGatewayId: created.requireEgressOnlyInternetGatewayId() };
    case 'nat-gateway':
      return { NatGatewayId: created.get(target.natGatewayKey) };
  }
}

/** Runs one step and returns the ID to show next to its label, if it has one. */
async function runStep(context: StepContext, action: WorkflowAction): Promise<string | undefined> {
  const { client, created, tags } = context;
  switch (action.type) {
    case 'create-vpc': {
      const output = await client.send(
        new CreateVpcCommand({
          CidrBlock: context.input.cidrBlock,
          AmazonProvidedIpv6CidrBlock: context.input.ipv6 === 'amazon' || undefined,
          InstanceTenancy: context.input.tenancy,
          TagSpecifications: toTagSpecifications('vpc', action.name, tags),
        }),
      );
      created.vpcId = output.Vpc?.VpcId ?? null;
      return created.requireVpcId();
    }
    case 'set-vpc-attribute': {
      await client.send(
        new ModifyVpcAttributeCommand({
          VpcId: created.requireVpcId(),
          [action.attribute]: { Value: action.value },
        }),
      );
      return undefined;
    }
    case 'create-encryption-control':
      return createEncryptionControl(client, created.requireVpcId(), action.mode);
    case 'verify-vpc': {
      const vpcId = created.requireVpcId();
      await waitForVpc(context, vpcId);
      return vpcId;
    }
    case 'create-subnet': {
      const output = await client.send(
        new CreateSubnetCommand({
          VpcId: created.requireVpcId(),
          CidrBlock: action.cidrBlock,
          Ipv6CidrBlock:
            action.ipv6Index === null
              ? undefined
              : nthIpv6Subnet(created.requireIpv6CidrBlock(), action.ipv6Index),
          AvailabilityZone: action.availabilityZone,
          TagSpecifications: toTagSpecifications('subnet', action.name, tags),
        }),
      );
      return created.set(action.key, output.Subnet?.SubnetId ?? '');
    }
    case 'create-internet-gateway': {
      const output = await client.send(
        new CreateInternetGatewayCommand({
          TagSpecifications: toTagSpecifications('internet-gateway', action.name, tags),
        }),
      );
      created.internetGatewayId = output.InternetGateway?.InternetGatewayId ?? null;
      return created.internetGatewayId ?? undefined;
    }
    case 'attach-internet-gateway': {
      await client.send(
        new AttachInternetGatewayCommand({
          InternetGatewayId: created.requireInternetGatewayId(),
          VpcId: created.requireVpcId(),
        }),
      );
      return undefined;
    }
    case 'create-egress-only-internet-gateway': {
      const output = await client.send(
        new CreateEgressOnlyInternetGatewayCommand({
          VpcId: created.requireVpcId(),
          TagSpecifications: toTagSpecifications('egress-only-internet-gateway', action.name, tags),
        }),
      );
      created.egressOnlyInternetGatewayId =
        output.EgressOnlyInternetGateway?.EgressOnlyInternetGatewayId ?? null;
      return created.requireEgressOnlyInternetGatewayId();
    }
    case 'create-route-table': {
      const output = await client.send(
        new CreateRouteTableCommand({
          VpcId: created.requireVpcId(),
          TagSpecifications: toTagSpecifications('route-table', action.name, tags),
        }),
      );
      const routeTableId = output.RouteTable?.RouteTableId ?? '';
      created.routeTableIds.push(routeTableId);
      return created.set(action.key, routeTableId);
    }
    case 'create-route': {
      await client.send(
        new CreateRouteCommand({
          RouteTableId: created.get(action.routeTableKey),
          ...(action.destination.includes(':')
            ? { DestinationIpv6CidrBlock: action.destination }
            : { DestinationCidrBlock: action.destination }),
          ...routeTargetInput(created, action.target),
        }),
      );
      return undefined;
    }
    case 'associate-route-table': {
      await client.send(
        new AssociateRouteTableCommand({
          RouteTableId: created.get(action.routeTableKey),
          SubnetId: created.get(action.subnetKey),
        }),
      );
      return undefined;
    }
    case 'allocate-address': {
      const output = await client.send(
        new AllocateAddressCommand({
          Domain: 'vpc',
          TagSpecifications: toTagSpecifications('elastic-ip', action.name, tags),
        }),
      );
      return created.set(action.key, output.AllocationId ?? '');
    }
    case 'create-nat-gateway': {
      const output = await client.send(
        new CreateNatGatewayCommand({
          SubnetId: created.get(action.subnetKey),
          AllocationId: created.get(action.addressKey),
          ConnectivityType: 'public',
          TagSpecifications: toTagSpecifications('natgateway', action.name, tags),
        }),
      );
      const natGatewayId = output.NatGateway?.NatGatewayId ?? '';
      created.natGatewayIds.push(natGatewayId);
      return created.set(action.key, natGatewayId);
    }
    case 'wait-nat-gateways':
      await waitForNatGateways(context);
      return undefined;
    case 'create-s3-endpoint': {
      const output = await client.send(
        new CreateVpcEndpointCommand({
          VpcId: created.requireVpcId(),
          VpcEndpointType: 'Gateway',
          ServiceName: await s3ServiceName(client),
          RouteTableIds: action.routeTableKeys.map((key) => created.get(key)),
          TagSpecifications: toTagSpecifications('vpc-endpoint', action.name, tags),
        }),
      );
      return output.VpcEndpoint?.VpcEndpointId ?? undefined;
    }
    case 'verify-route-tables': {
      const output = await client.send(
        new DescribeRouteTablesCommand({ RouteTableIds: created.routeTableIds }),
      );
      if ((output.RouteTables?.length ?? 0) !== created.routeTableIds.length) {
        throw new Error('Not every route table of the workflow was found.');
      }
      return undefined;
    }
  }
}

/**
 * Runs "VPC and more" step by step, as the console's workflow page does. A failed step stops
 * the run: later steps stay "not-started" and what was created is kept. When CreateVpc itself
 * fails nothing exists yet, so its error is thrown for the normal error response.
 */
export async function runVpcWorkflow(
  client: EC2Client,
  input: VpcWorkflowInput,
  waitOptions: WaitOptions = {},
): Promise<WorkflowResult> {
  const created = new CreatedResources();
  const context: StepContext = { client, input, created, tags: input.tags, waitOptions };
  const steps: WorkflowStepResult[] = [];
  let failed = false;
  for (const [index, step] of buildWorkflowPlan(input).entries()) {
    if (failed) {
      steps.push(notStarted(step));
      continue;
    }
    try {
      const resourceId = await runStep(context, step.action);
      steps.push({ label: step.label, status: 'complete', ...(resourceId ? { resourceId } : {}) });
    } catch (error) {
      // Nothing exists before the first step, so its error is the response
      if (index === 0) throw error;
      failed = true;
      steps.push({ label: step.label, status: 'failed', error: toApiError(error).message });
    }
  }
  return { vpcId: created.vpcId, status: failed ? 'failed' : 'complete', steps };
}
