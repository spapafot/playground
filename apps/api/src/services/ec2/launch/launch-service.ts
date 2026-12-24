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
import type { LaunchSettingsInput } from '../launch-templates/launch-settings.js';
import { type SettingsSource, toLaunchFieldsFrom } from '../launch-templates/settings-source.js';
import { ec2Error } from '../security-groups/network-security-helpers.js';
import {
  NEW_SECURITY_GROUP_PLACEHOLDER,
  authorizeWizardRules,
  createWizardSecurityGroup,
  withNewSecurityGroup,
  toAuthorizeIngressRequest,
  toCreateSecurityGroupRequest,
  type WizardSecurityGroupInput,
} from './launch-security-group.js';

const HTTP_BAD_REQUEST = 400;
const DRY_RUN_PASSED = 'DryRunOperation';

export interface LaunchInput {
  count: number;
  settings: LaunchSettingsInput;
  /**
   * What the form started from: the version of a template to launch from, or the instance of
   * "Launch more like this".
   */
  source?: SettingsSource;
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

function withSecurityGroup(
  settings: LaunchSettingsInput,
  groupId: string | null,
): LaunchSettingsInput {
  if (!groupId) return settings;
  return { ...settings, securityGroupIds: [...(settings.securityGroupIds ?? []), groupId] };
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

  async function withSubnet(input: LaunchInput): Promise<LaunchSettingsInput> {
    if (!input.pickSubnet) return input.settings;
    return {
      ...input.settings,
      subnetId: await pickSubnet(
        input.pickSubnet.vpcId,
        input.settings.instanceType ?? input.pickSubnet.instanceType,
        input.pickSubnet.availabilityZone,
      ),
    };
  }

  async function buildRequest(
    input: LaunchInput,
    settings: LaunchSettingsInput,
  ): Promise<RunInstancesRequest> {
    const { source } = input;
    return {
      MinCount: input.count,
      MaxCount: input.count,
      LaunchTemplate:
        source && 'launchTemplateId' in source
          ? { LaunchTemplateId: source.launchTemplateId, Version: source.version }
          : undefined,
      ...(await toLaunchFieldsFrom(getClient(), source, settings)),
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
      const group = input.createSecurityGroup;
      const settings = await withSubnet(input);
      return {
        createSecurityGroup: group ? toCreateSecurityGroupRequest(group) : null,
        authorizeSecurityGroupIngress: group
          ? toAuthorizeIngressRequest(group, NEW_SECURITY_GROUP_PLACEHOLDER)
          : null,
        runInstances: await buildRequest(
          input,
          withSecurityGroup(settings, group ? NEW_SECURITY_GROUP_PLACEHOLDER : null),
        ),
      };
    },

    async launchInstances(input: LaunchInput): Promise<LaunchResult> {
      const client = getClient();
      const settings = await withSubnet(input);
      await dryRun(await buildRequest(input, settings));
      const steps: LaunchStep[] = [step('Initializing requests', 'succeeded')];

      const run = async (groupId: string | null): Promise<LaunchResult> => {
        const response = await client.send(
          new RunInstancesCommand(await buildRequest(input, withSecurityGroup(settings, groupId))),
        );
        const instances = response.Instances ?? [];
        steps.push(step('Launch initiation', 'succeeded'));
        return {
          instanceIds: instances.map((instance) => instance.InstanceId ?? ''),
          securityGroupId: groupId,
          steps,
        };
      };
      const group = input.createSecurityGroup;
      if (!group) {
        steps.push(step('Creating security groups', 'skipped'));
        steps.push(step('Creating security group rules', 'skipped'));
        return run(null);
      }
      const groupId = await createWizardSecurityGroup(client, group);
      steps.push(step('Creating security groups', 'succeeded'));
      return withNewSecurityGroup(client, groupId, async () => {
        const authorized = await authorizeWizardRules(client, group, groupId);
        steps.push(step('Creating security group rules', authorized ? 'succeeded' : 'skipped'));
        return run(groupId);
      });
    },
  };
}

export type LaunchService = ReturnType<typeof createLaunchService>;
