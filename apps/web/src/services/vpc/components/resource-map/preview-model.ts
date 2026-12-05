import type { VpcAndMorePlan } from '../../create-vpc/vpc-and-more-plan';
import {
  buildResourceMapModel,
  CONNECTION_TYPE_LABELS,
  formatRouteCount,
  type ResourceMapModel,
} from './resource-map-model';

const PREVIEW_VPC_KEY = 'vpc';

/** Without "Name tag auto-generation" the Preview names each node by its type (convention). */
const TYPE_LABELS = {
  vpc: 'VPC',
  publicSubnet: 'Public subnet',
  privateSubnet: 'Private subnet',
  publicRouteTable: 'Public route table',
  privateRouteTable: 'Private route table',
};

/** The Create VPC Preview: the resources "VPC and more" will create, nothing linked yet. */
export function previewResourceMapModel(
  plan: VpcAndMorePlan,
  vpcCidrBlock: string,
): ResourceMapModel {
  return buildResourceMapModel({
    vpc: {
      id: PREVIEW_VPC_KEY,
      label: plan.vpcName ?? TYPE_LABELS.vpc,
      detail: vpcCidrBlock || null,
      href: null,
    },
    subnets: plan.subnets.map((subnet) => ({
      id: subnet.key,
      label:
        subnet.name ??
        (subnet.kind === 'public' ? TYPE_LABELS.publicSubnet : TYPE_LABELS.privateSubnet),
      detail: subnet.cidrBlock || null,
      href: null,
      zone: subnet.zone,
      routeTableId: subnet.routeTableKey,
      subnetKind: subnet.kind,
    })),
    routeTables: plan.routeTables.map((table) => ({
      id: table.key,
      label:
        table.name ??
        (table.kind === 'public' ? TYPE_LABELS.publicRouteTable : TYPE_LABELS.privateRouteTable),
      detail: formatRouteCount(table.routeCount),
      href: null,
      connectionIds: table.connectionKeys,
    })),
    connections: plan.connections.map((connection) => ({
      id: connection.key,
      label: connection.name ?? CONNECTION_TYPE_LABELS[connection.type],
      // Without a name the label already is the type
      detail: connection.name ? CONNECTION_TYPE_LABELS[connection.type] : null,
      href: null,
    })),
  });
}
