import {
  type CpuOptions,
  DescribeInstanceTypesCommand,
  type EC2Client,
  GetLaunchTemplateDataCommand,
  type _InstanceType,
  type LaunchTemplateInstanceNetworkInterfaceSpecification,
  type ResponseLaunchTemplateData,
} from '@aws-sdk/client-ec2';
import { type LaunchTemplateData, toLaunchTemplateData } from './launch-settings.js';

const RESERVED_TAG_PREFIX = 'aws:';

/** An interface and its addresses belong to the one instance; a template asks for new ones. */
function withoutAddresses(
  item: LaunchTemplateInstanceNetworkInterfaceSpecification,
  isOnlyInterface: boolean,
): LaunchTemplateInstanceNetworkInterfaceSpecification {
  const secondaryCount = (item.PrivateIpAddresses?.length ?? 0) - 1;
  return {
    ...item,
    NetworkInterfaceId: undefined,
    PrivateIpAddress: undefined,
    PrivateIpAddresses: undefined,
    Ipv6Addresses: undefined,
    SecondaryPrivateIpAddressCount: secondaryCount > 0 ? secondaryCount : undefined,
    // EC2 gives a public address only to an instance that launches with one interface
    AssociatePublicIpAddress: isOnlyInterface ? item.AssociatePublicIpAddress : undefined,
  };
}

/** What a template can use again; the raw answer is refused when an instance launches from it. */
function toReusableData(
  data: ResponseLaunchTemplateData,
  hasDefaultCpus: boolean,
): ResponseLaunchTemplateData {
  const interfaces = data.NetworkInterfaces ?? [];
  const hasSubnet = interfaces.some((item) => item.SubnetId);
  return {
    ...data,
    NetworkInterfaces: interfaces.map((item) => withoutAddresses(item, interfaces.length === 1)),
    Placement: {
      ...data.Placement,
      GroupName: data.Placement?.GroupName || undefined,
      // The subnet decides the zone
      AvailabilityZone: hasSubnet ? undefined : data.Placement?.AvailabilityZone,
    },
    CpuOptions: hasDefaultCpus ? undefined : data.CpuOptions,
    TagSpecifications: data.TagSpecifications?.map((specification) => ({
      ...specification,
      Tags: specification.Tags?.filter((tag) => !tag.Key?.startsWith(RESERVED_TAG_PREFIX)),
    })),
  };
}

/** Default CPU counts would stay in the template when somebody changes its instance type. */
async function areDefaultCpus(
  client: EC2Client,
  instanceType: _InstanceType | undefined,
  cpus: Pick<CpuOptions, 'CoreCount' | 'ThreadsPerCore'>,
): Promise<boolean> {
  if (!instanceType) return false;
  const response = await client.send(
    new DescribeInstanceTypesCommand({ InstanceTypes: [instanceType] }),
  );
  const defaults = response.InstanceTypes?.[0]?.VCpuInfo;
  return (
    cpus.CoreCount === defaults?.DefaultCores &&
    cpus.ThreadsPerCore === defaults?.DefaultThreadsPerCore
  );
}

/** The settings of an instance as launch template data, for "Create template from instance". */
export async function readInstanceTemplateData(
  client: EC2Client,
  instanceId: string,
): Promise<LaunchTemplateData> {
  const response = await client.send(new GetLaunchTemplateDataCommand({ InstanceId: instanceId }));
  const data = response.LaunchTemplateData ?? {};
  const { AmdSevSnp, NestedVirtualization, ...cpus } = data.CpuOptions ?? {};
  const hasDefaultCpus =
    !AmdSevSnp && !NestedVirtualization && (await areDefaultCpus(client, data.InstanceType, cpus));
  return toLaunchTemplateData(toReusableData(data, hasDefaultCpus));
}
