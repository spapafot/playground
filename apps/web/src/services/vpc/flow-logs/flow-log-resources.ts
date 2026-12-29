import { ec2Paths } from '../../ec2/ec2-paths';
import { transitGatewayPaths, VPC_SEARCH_PARAMS, vpcPaths } from '../vpc-paths';

/** What Create flow log needs to know of a kind of resource. */
interface FlowLogResourceKind {
  id: 'vpc' | 'subnet' | 'network-interface' | 'transit-gateway';
  idPrefix: string;
  listTitle: string;
  listPath: string;
  /** Names the list inside a sentence, as in "Could not load subnets". */
  label: string;
  /** Its records have other fields, no traffic type and a fixed interval. */
  isTransitGateway: boolean;
  detailPath: (resourceId: string) => string;
  flowLogsPath: (resourceId: string) => string;
}

const VPC_KIND: FlowLogResourceKind = {
  id: 'vpc',
  idPrefix: 'vpc-',
  listTitle: 'Your VPCs',
  listPath: vpcPaths.vpcs,
  label: 'VPCs',
  isTransitGateway: false,
  detailPath: (vpcId) => vpcPaths.vpc(vpcId),
  flowLogsPath: (vpcId) => vpcPaths.vpc(vpcId, 'flow-logs'),
};

const OTHER_KINDS: readonly FlowLogResourceKind[] = [
  {
    id: 'subnet',
    idPrefix: 'subnet-',
    listTitle: 'Subnets',
    listPath: vpcPaths.subnets,
    label: 'subnets',
    isTransitGateway: false,
    detailPath: (subnetId) => vpcPaths.subnet(subnetId),
    flowLogsPath: (subnetId) => vpcPaths.subnet(subnetId, 'flow-logs'),
  },
  {
    id: 'network-interface',
    idPrefix: 'eni-',
    listTitle: 'Network interfaces',
    listPath: ec2Paths.networkInterfaces,
    label: 'network interfaces',
    isTransitGateway: false,
    detailPath: (networkInterfaceId) => ec2Paths.networkInterface(networkInterfaceId),
    flowLogsPath: (networkInterfaceId) =>
      ec2Paths.networkInterface(networkInterfaceId, 'flow-logs'),
  },
  {
    id: 'transit-gateway',
    idPrefix: 'tgw-',
    listTitle: 'Transit gateways',
    listPath: transitGatewayPaths.list,
    label: 'transit gateways',
    isTransitGateway: true,
    detailPath: (transitGatewayId) => transitGatewayPaths.details(transitGatewayId),
    flowLogsPath: (transitGatewayId) => transitGatewayPaths.details(transitGatewayId, 'flow-logs'),
  },
];

/** The resources of ?resourceIds=. */
export function readResourceIds(searchParams: URLSearchParams): string[] {
  const ids = (searchParams.get(VPC_SEARCH_PARAMS.resourceIds) ?? '').split(',');
  return [...new Set(ids.map((id) => id.trim()).filter(Boolean))];
}

/** A request takes one kind, so the first ID tells it. Without a known one it is a VPC. */
export function resourceKindOf(resourceIds: readonly string[]): FlowLogResourceKind {
  const [firstId = ''] = resourceIds;
  return OTHER_KINDS.find((kind) => firstId.startsWith(kind.idPrefix)) ?? VPC_KIND;
}
