import {
  type EC2Client,
  type NetworkInterface,
  paginateDescribeNetworkInterfaces,
} from '@aws-sdk/client-ec2';
import { nameFromTags } from '../../ec2/ec2-mappers.js';
import { collect } from '../vpc-pages.js';
import {
  listActiveInstances,
  listNonDefaultSecurityGroups,
  listOtherNetworkInterfaces,
} from './vpc-dependencies.js';

const NAMED_LIMIT = 5;
/** Elastic Load Balancing describes its interfaces as "ELB net/<name>/<id>" or "ELB <name>". */
const LOAD_BALANCER_INTERFACE = /^ELB (?:\w+\/)?([^/]+)/;

function withDetail(id: string | undefined, detail: string | null | undefined): string {
  return detail ? `${id} (${detail})` : (id ?? '');
}

/** "<instruction>: <name>, <name>." with the first names only, or nothing without a name. */
function toSentence(instruction: string, names: readonly string[]): string[] {
  if (names.length === 0) return [];
  const more = names.length - NAMED_LIMIT;
  const shown = names.slice(0, NAMED_LIMIT).join(', ');
  return [`${instruction}: ${shown}${more > 0 ? ` and ${more} more` : ''}.`];
}

function loadBalancerName({ Description }: NetworkInterface): string | undefined {
  return LOAD_BALANCER_INTERFACE.exec(Description ?? '')?.[1];
}

/** Interfaces in other VPCs that hold a group of this one, which its VPC associations allow. */
async function listInterfacesOutside(
  client: EC2Client,
  vpcId: string,
): Promise<NetworkInterface[]> {
  const groups = await listNonDefaultSecurityGroups(client, vpcId);
  if (groups.length === 0) return [];
  const Filters = [{ Name: 'group-id', Values: groups.map((group) => group.GroupId ?? '') }];
  const interfaces = await collect(
    paginateDescribeNetworkInterfaces({ client }, { Filters }),
    (page) => page.NetworkInterfaces,
  );
  return interfaces.filter((networkInterface) => networkInterface.VpcId !== vpcId);
}

/**
 * What stops Delete VPC, as sentences that name it. Playground does not remove these resources,
 * so the user has to. A rule of a peer VPC that names a group of this one is no blocker: EC2
 * deletes the group and calls the rule stale.
 */
export async function listDeletionBlockers(client: EC2Client, vpcId: string): Promise<string[]> {
  const [instances, networkInterfaces, interfacesOutside] = await Promise.all([
    listActiveInstances(client, vpcId),
    listOtherNetworkInterfaces(client, vpcId),
    listInterfacesOutside(client, vpcId),
  ]);
  const loadBalancers = new Set(
    networkInterfaces.map(loadBalancerName).filter((name) => name !== undefined),
  );
  return [
    ...toSentence(
      'Terminate the instances in this VPC first',
      instances.map((instance) => withDetail(instance.InstanceId, nameFromTags(instance.Tags))),
    ),
    ...toSentence('Delete the load balancers in this VPC first', [...loadBalancers]),
    ...toSentence(
      'Delete the network interfaces in this VPC first',
      networkInterfaces
        .filter((networkInterface) => !loadBalancerName(networkInterface))
        .map(({ NetworkInterfaceId, Description }) => withDetail(NetworkInterfaceId, Description)),
    ),
    ...toSentence(
      'Take the security groups of this VPC off the network interfaces of other VPCs first',
      interfacesOutside.map(({ NetworkInterfaceId, VpcId }) =>
        withDetail(NetworkInterfaceId, VpcId),
      ),
    ),
  ];
}
