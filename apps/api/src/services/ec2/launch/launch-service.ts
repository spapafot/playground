import {
  type AuthorizeSecurityGroupIngressRequest,
  type CreateSecurityGroupRequest,
  type EC2Client,
  type RunInstancesRequest,
  RunInstancesCommand,
  type Subnet,
  paginateDescribeInstanceTypeOfferings,
  paginateDescribeSubnets,
} from '@aws-sdk/client-ec2';
import {
  type LaunchSettingsInput,
  toRunInstancesFields,
} from '../launch-templates/launch-settings.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';
import {
  NEW_SECURITY_GROUP_PLACEHOLDER,
  authorizeWizardRules,
  createWizardSecurityGroup,
  rollBackSecurityGroup,
  toAuthorizeIngressRequest,
  toCreateSecurityGroupRequest,
  type WizardSecurityGroupInput,
} from './launch-security-group.js';

const HTTP_BAD_REQUEST = 400;
const DRY_RUN_PASSED = 'DryRunOperation';

export interface LaunchInput {
  count: number;
  settings: LaunchSettingsInput;
  /** Launch from this template version; settings then hold only the overrides. */
  launchTemplate?: { launchTemplateId: string; version: string };
  /**
   * "No preference": a default subnet of this VPC in a zone that offers the type. The zone is
   * given when the launch uses capacity that exists in one zone only.
   */
  pickSubnet?: { vpcId: string; instanceType?: string; availabilityZone?: string };
  createSecurityGroup?: WizardSecurityGroupInput;
}

export type LaunchStepName =
  | 'Initializing requests'
  | 'Creating security groups'
  | 'Creating security group rules'
  | 'Launch initiation';

export interface LaunchStep {
  name: LaunchStepName;
  status: 'succeeded' | 'skipped';
}

export interface LaunchResult {
  instanceIds: string[];
  /** The launch-wizard group created for this launch, or null. */
  securityGroupId: string | null;
  steps: LaunchStep[];
}

/** The requests a launch would send, for "Preview code". */
export interface LaunchPreview {
  createSecurityGroup: CreateSecurityGroupRequest | null;
  authorizeSecurityGroupIngress: AuthorizeSecurityGroupIngressRequest | null;
  runInstances: RunInstancesRequest;
}

function step(name: LaunchStepName, status: LaunchStep['status']): LaunchStep {
  return { name, status };
}

function isDryRunPass(error: unknown): boolean {
  return error instanceof Error && error.name === DRY_RUN_PASSED;
}

/** Adds a group to the request, on network interface 0 when the request uses one. */
function withSecurityGroup(request: RunInstancesRequest, groupId: string): RunInstancesRequest {
  const [primary, ...others] = request.NetworkInterfaces ?? [];
  if (primary) {
    return {
      ...request,
      NetworkInterfaces: [{ ...primary, Groups: [...(primary.Groups ?? []), groupId] }, ...others],
    };
  }
  return { ...request, SecurityGroupIds: [...(request.SecurityGroupIds ?? []), groupId] };
}

export function createLaunchService(getClient: () => EC2Client) {
  async function offeredZones(instanceType: string): Promise<Set<string>> {
    const zones = new Set<string>();
    const pages = paginateDescribeInstanceTypeOfferings(
      { client: getClient() },
      {
        LocationType: 'availability-zone',
        Filters: [{ Name: 'instance-type', Values: [instanceType] }],
      },
    );
    for await (const page of pages) {
      for (const offering of page.InstanceTypeOfferings ?? []) {
        if (offering.Location) zones.add(offering.Location);
      }
    }
    return zones;
  }

  async function subnetsOf(vpcId: string): Promise<Subnet[]> {
    const subnets: Subnet[] = [];
    const pages = paginateDescribeSubnets(
      { client: getClient() },
      { Filters: [{ Name: 'vpc-id', Values: [vpcId] }] },
    );
    for await (const page of pages) subnets.push(...(page.Subnets ?? []));
    return subnets;
  }

  /**
   * The console's "No preference (Default subnet in any availability zone)". The emulator would
   * take the us-east-1a subnet, which fails for a type that zone does not offer.
   */
  async function pickSubnet(
    vpcId: string,
    instanceType: string | undefined,
    availabilityZone: string | undefined,
  ): Promise<string> {
    const subnets = (await subnetsOf(vpcId)).filter(
      (subnet) => !availabilityZone || subnet.AvailabilityZone === availabilityZone,
    );
    const defaults = subnets.filter((subnet) => subnet.DefaultForAz);
    const candidates = (defaults.length > 0 ? defaults : subnets).sort((a, b) =>
      (a.AvailabilityZone ?? '').localeCompare(b.AvailabilityZone ?? ''),
    );
    const zones = instanceType ? await offeredZones(instanceType) : null;
    const subnet = candidates.find(
      (candidate) => !zones || zones.has(candidate.AvailabilityZone ?? ''),
    );
    if (!subnet?.SubnetId) {
      const place = availabilityZone ? ` in ${availabilityZone}` : '';
      throw ec2Error(
        'Unsupported',
        instanceType && candidates.length > 0
          ? `The instance type ${instanceType} is not offered in any Availability Zone of ${vpcId}${place}.`
          : `The VPC ${vpcId} has no subnet${place}.`,
        HTTP_BAD_REQUEST,
      );
    }
    return subnet.SubnetId;
  }

  async function buildRequest(input: LaunchInput): Promise<RunInstancesRequest> {
    const settings = input.pickSubnet
      ? {
          ...input.settings,
          subnetId: await pickSubnet(
            input.pickSubnet.vpcId,
            input.settings.instanceType ?? input.pickSubnet.instanceType,
            input.pickSubnet.availabilityZone,
          ),
        }
      : input.settings;
    return {
      MinCount: input.count,
      MaxCount: input.count,
      LaunchTemplate: input.launchTemplate
        ? {
            LaunchTemplateId: input.launchTemplate.launchTemplateId,
            Version: input.launchTemplate.version,
          }
        : undefined,
      ...toRunInstancesFields(settings),
    };
  }

  /** A DryRun call checks the request (the instance type's zones, mainly) before anything exists. */
  async function dryRun(request: RunInstancesRequest): Promise<void> {
    try {
      await getClient().send(new RunInstancesCommand({ ...request, DryRun: true }));
    } catch (error) {
      if (!isDryRunPass(error)) throw error;
    }
  }

  return {
    async previewLaunch(input: LaunchInput): Promise<LaunchPreview> {
      const request = await buildRequest(input);
      const group = input.createSecurityGroup;
      return {
        createSecurityGroup: group ? toCreateSecurityGroupRequest(group) : null,
        authorizeSecurityGroupIngress: group
          ? toAuthorizeIngressRequest(group, NEW_SECURITY_GROUP_PLACEHOLDER)
          : null,
        runInstances: group ? withSecurityGroup(request, NEW_SECURITY_GROUP_PLACEHOLDER) : request,
      };
    },

    async launchInstances(input: LaunchInput): Promise<LaunchResult> {
      const client = getClient();
      const request = await buildRequest(input);
      await dryRun(request);
      const steps: LaunchStep[] = [step('Initializing requests', 'succeeded')];

      const group = input.createSecurityGroup;
      let groupId: string | null = null;
      try {
        if (group) {
          groupId = await createWizardSecurityGroup(client, group);
          steps.push(step('Creating security groups', 'succeeded'));
          const authorized = await authorizeWizardRules(client, group, groupId);
          steps.push(step('Creating security group rules', authorized ? 'succeeded' : 'skipped'));
        } else {
          steps.push(step('Creating security groups', 'skipped'));
          steps.push(step('Creating security group rules', 'skipped'));
        }
        const response = await client.send(
          new RunInstancesCommand(groupId ? withSecurityGroup(request, groupId) : request),
        );
        const instances = response.Instances ?? [];
        steps.push(step('Launch initiation', 'succeeded'));
        return {
          instanceIds: instances.map((instance) => instance.InstanceId ?? ''),
          securityGroupId: groupId,
          steps,
        };
      } catch (error) {
        if (groupId) await rollBackSecurityGroup(client, groupId);
        throw error;
      }
    },
  };
}

export type LaunchService = ReturnType<typeof createLaunchService>;
