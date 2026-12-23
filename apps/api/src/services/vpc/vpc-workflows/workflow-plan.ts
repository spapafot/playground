import type { Ec2Tag } from '../../ec2/ec2-mappers.js';
import type { EncryptionControlChoice } from '../encryption-controls/encryption-controls-service.js';

/** The "VPC and more" form as POST /api/vpc/vpc-workflows receives it. */
export interface VpcWorkflowInput {
  /** The "Name tag auto-generation" value, or null when auto-generation is off. */
  namePrefix: string | null;
  cidrBlock: string;
  tenancy: 'default' | 'dedicated';
  encryptionControl: EncryptionControlChoice;
  /** Zone names, one per AZ, in the order of the "Customize AZs" selects. */
  availabilityZones: string[];
  /** One block per AZ, or none. */
  publicSubnetCidrs: string[];
  /** One or two blocks per AZ, or none. */
  privateSubnetCidrs: string[];
  natGateways: 'none' | 'zonal';
  vpcEndpoints: 'none' | 's3-gateway';
  /** An Amazon-provided block for the VPC, with a /64 for every subnet. */
  ipv6: 'none' | 'amazon';
  /** Outbound IPv6 for the private subnets. */
  egressOnlyInternetGateway: boolean;
  dnsHostnames: boolean;
  dnsResolution: boolean;
  /** "Additional tags", added to every resource. */
  tags: Ec2Tag[];
}

/** The console's step wording (docs/screens/vpc.md, "Create VPC workflow"). */
export const STEP_LABELS = {
  createVpc: 'Create VPC',
  enableDnsHostnames: 'Enable DNS hostnames',
  enableDnsResolution: 'Enable DNS resolution',
  disableDnsResolution: 'Disable DNS resolution',
  createEncryptionControl: 'Create encryption control',
  verifyVpc: 'Verifying VPC creation',
  createSubnet: 'Create subnet',
  createInternetGateway: 'Create internet gateway',
  attachInternetGateway: 'Attach internet gateway to the VPC',
  createEgressOnlyInternetGateway: 'Create egress-only internet gateway',
  createRouteTable: 'Create route table',
  createRoute: 'Create route',
  associateRouteTable: 'Associate route table',
  allocateAddress: 'Allocate elastic IP',
  createNatGateway: 'Create NAT gateway',
  waitNatGateways: 'Wait NAT Gateways to activate',
  createS3Endpoint: 'Create S3 endpoint',
  verifyRouteTables: 'Verifying route table creation',
} as const;

const DEFAULT_ROUTE_DESTINATION = '0.0.0.0/0';
const DEFAULT_IPV6_ROUTE_DESTINATION = '::/0';

export type RouteTarget =
  | { kind: 'internet-gateway' }
  | { kind: 'egress-only-internet-gateway' }
  | { kind: 'nat-gateway'; natGatewayKey: string };

/** One step; keys name the resources earlier steps created, so the plan needs no IDs. */
export type WorkflowAction =
  | { type: 'create-vpc'; name: string | null }
  | {
      type: 'set-vpc-attribute';
      attribute: 'EnableDnsHostnames' | 'EnableDnsSupport';
      value: boolean;
    }
  | { type: 'create-encryption-control'; mode: 'monitor' | 'enforce' }
  | { type: 'verify-vpc' }
  | {
      type: 'create-subnet';
      key: string;
      cidrBlock: string;
      /** Which /64 of the VPC's IPv6 block the subnet gets, or null without IPv6. */
      ipv6Index: number | null;
      availabilityZone: string;
      name: string | null;
    }
  | { type: 'create-internet-gateway'; name: string | null }
  | { type: 'attach-internet-gateway' }
  | { type: 'create-egress-only-internet-gateway'; name: string | null }
  | { type: 'create-route-table'; key: string; name: string | null }
  | {
      type: 'create-route';
      routeTableKey: string;
      /** "0.0.0.0/0" or "::/0". */
      destination: string;
      target: RouteTarget;
    }
  | { type: 'associate-route-table'; routeTableKey: string; subnetKey: string }
  | { type: 'allocate-address'; key: string; name: string | null }
  | {
      type: 'create-nat-gateway';
      key: string;
      subnetKey: string;
      addressKey: string;
      name: string | null;
    }
  | { type: 'wait-nat-gateways' }
  | { type: 'create-s3-endpoint'; routeTableKeys: string[]; name: string | null }
  | { type: 'verify-route-tables' };

export interface PlannedStep {
  label: string;
  action: WorkflowAction;
}

interface PlannedSubnet {
  key: string;
  /** 1-based, as in the generated names ("public1", "private2"). */
  index: number;
  zone: string;
  cidrBlock: string;
  ipv6Index: number | null;
}

const publicSubnetKey = (index: number) => `subnet:public:${index}`;
const privateSubnetKey = (index: number) => `subnet:private:${index}`;
const privateRouteTableKey = (index: number) => `rtb:private:${index}`;
const PUBLIC_ROUTE_TABLE_KEY = 'rtb:public';
const natGatewayKey = (zone: string) => `nat:${zone}`;
const addressKey = (zone: string) => `eip:${zone}`;

function named(prefix: string | null, suffix: string): string | null {
  return prefix ? `${prefix}-${suffix}` : null;
}

/** Public subnet i sits in AZ i; private subnets go round the AZs (private3 is in the first). */
function plannedSubnets(input: VpcWorkflowInput) {
  const zones = input.availabilityZones;
  const zoneAt = (position: number) => zones[position % zones.length] ?? '';
  // The public subnets take the first /64 blocks, the private ones those after them
  const ipv6IndexAt = (position: number) => (input.ipv6 === 'amazon' ? position : null);
  const publicSubnets: PlannedSubnet[] = input.publicSubnetCidrs.map((cidrBlock, position) => ({
    key: publicSubnetKey(position + 1),
    index: position + 1,
    zone: zoneAt(position),
    cidrBlock,
    ipv6Index: ipv6IndexAt(position),
  }));
  const privateSubnets: PlannedSubnet[] = input.privateSubnetCidrs.map((cidrBlock, position) => ({
    key: privateSubnetKey(position + 1),
    index: position + 1,
    zone: zoneAt(position),
    cidrBlock,
    ipv6Index: ipv6IndexAt(publicSubnets.length + position),
  }));
  return { publicSubnets, privateSubnets };
}

function vpcSteps(input: VpcWorkflowInput): PlannedStep[] {
  const prefix = input.namePrefix;
  const steps: PlannedStep[] = [
    { label: STEP_LABELS.createVpc, action: { type: 'create-vpc', name: named(prefix, 'vpc') } },
  ];
  // A new VPC has resolution on and hostnames off; hostnames on needs resolution on, which the
  // input guarantees, so the console's order works
  if (input.dnsHostnames) {
    steps.push({
      label: STEP_LABELS.enableDnsHostnames,
      action: { type: 'set-vpc-attribute', attribute: 'EnableDnsHostnames', value: true },
    });
  }
  steps.push({
    label: input.dnsResolution ? STEP_LABELS.enableDnsResolution : STEP_LABELS.disableDnsResolution,
    action: {
      type: 'set-vpc-attribute',
      attribute: 'EnableDnsSupport',
      value: input.dnsResolution,
    },
  });
  if (input.encryptionControl !== 'none') {
    steps.push({
      label: STEP_LABELS.createEncryptionControl,
      action: { type: 'create-encryption-control', mode: input.encryptionControl },
    });
  }
  steps.push({ label: STEP_LABELS.verifyVpc, action: { type: 'verify-vpc' } });
  return steps;
}

function subnetSteps(prefix: string | null, subnets: readonly PlannedSubnet[], kind: string) {
  return subnets.map((subnet): PlannedStep => ({
    label: STEP_LABELS.createSubnet,
    action: {
      type: 'create-subnet',
      key: subnet.key,
      cidrBlock: subnet.cidrBlock,
      ipv6Index: subnet.ipv6Index,
      availabilityZone: subnet.zone,
      name: named(prefix, `subnet-${kind}${subnet.index}-${subnet.zone}`),
    },
  }));
}

function routeStep(routeTableKey: string, destination: string, target: RouteTarget): PlannedStep {
  return {
    label: STEP_LABELS.createRoute,
    action: { type: 'create-route', routeTableKey, destination, target },
  };
}

function publicRoutingSteps(
  prefix: string | null,
  publicSubnets: readonly PlannedSubnet[],
  hasIpv6: boolean,
) {
  if (publicSubnets.length === 0) return [];
  return [
    {
      label: STEP_LABELS.createInternetGateway,
      action: { type: 'create-internet-gateway', name: named(prefix, 'igw') },
    },
    { label: STEP_LABELS.attachInternetGateway, action: { type: 'attach-internet-gateway' } },
    {
      label: STEP_LABELS.createRouteTable,
      action: {
        type: 'create-route-table',
        key: PUBLIC_ROUTE_TABLE_KEY,
        name: named(prefix, 'rtb-public'),
      },
    },
    routeStep(PUBLIC_ROUTE_TABLE_KEY, DEFAULT_ROUTE_DESTINATION, { kind: 'internet-gateway' }),
    ...(hasIpv6
      ? [
          routeStep(PUBLIC_ROUTE_TABLE_KEY, DEFAULT_IPV6_ROUTE_DESTINATION, {
            kind: 'internet-gateway',
          }),
        ]
      : []),
    ...publicSubnets.map((subnet): PlannedStep => ({
      label: STEP_LABELS.associateRouteTable,
      action: {
        type: 'associate-route-table',
        routeTableKey: PUBLIC_ROUTE_TABLE_KEY,
        subnetKey: subnet.key,
      },
    })),
  ] satisfies PlannedStep[];
}

/** One NAT gateway per AZ, in that AZ's public subnet, each with its own Elastic IP. */
function natGatewaySteps(prefix: string | null, publicSubnets: readonly PlannedSubnet[]) {
  const steps: PlannedStep[] = [];
  for (const subnet of publicSubnets) {
    steps.push({
      label: STEP_LABELS.allocateAddress,
      action: {
        type: 'allocate-address',
        key: addressKey(subnet.zone),
        name: named(prefix, `eip-${subnet.zone}`),
      },
    });
  }
  for (const subnet of publicSubnets) {
    steps.push({
      label: STEP_LABELS.createNatGateway,
      action: {
        type: 'create-nat-gateway',
        key: natGatewayKey(subnet.zone),
        subnetKey: subnet.key,
        addressKey: addressKey(subnet.zone),
        name: named(prefix, `nat-public${subnet.index}-${subnet.zone}`),
      },
    });
  }
  steps.push({ label: STEP_LABELS.waitNatGateways, action: { type: 'wait-nat-gateways' } });
  return steps;
}

function privateRoutingSteps(
  prefix: string | null,
  privateSubnets: readonly PlannedSubnet[],
  natZones: ReadonlySet<string>,
  hasEgressOnlyGateway: boolean,
) {
  return privateSubnets.flatMap((subnet): PlannedStep[] => {
    const routeTableKey = privateRouteTableKey(subnet.index);
    const natRoute = natZones.has(subnet.zone)
      ? [
          routeStep(routeTableKey, DEFAULT_ROUTE_DESTINATION, {
            kind: 'nat-gateway',
            natGatewayKey: natGatewayKey(subnet.zone),
          }),
        ]
      : [];
    const egressOnlyRoute = hasEgressOnlyGateway
      ? [
          routeStep(routeTableKey, DEFAULT_IPV6_ROUTE_DESTINATION, {
            kind: 'egress-only-internet-gateway',
          }),
        ]
      : [];
    return [
      {
        label: STEP_LABELS.createRouteTable,
        action: {
          type: 'create-route-table',
          key: routeTableKey,
          name: named(prefix, `rtb-private${subnet.index}-${subnet.zone}`),
        },
      },
      ...natRoute,
      ...egressOnlyRoute,
      {
        label: STEP_LABELS.associateRouteTable,
        action: { type: 'associate-route-table', routeTableKey, subnetKey: subnet.key },
      },
    ];
  });
}

/**
 * Every step "VPC and more" runs, in order: the VPC and its settings, the subnets, the public
 * routing (internet gateway, one public route table for all public subnets), the NAT gateways, the
 * egress-only internet gateway,
 * one private route table per private subnet, the S3 endpoint and the final check. Pure, so
 * the order and the generated names can be tested without the emulator.
 */
export function buildWorkflowPlan(input: VpcWorkflowInput): PlannedStep[] {
  const prefix = input.namePrefix;
  const { publicSubnets, privateSubnets } = plannedSubnets(input);
  const hasNatGateways = input.natGateways === 'zonal' && publicSubnets.length > 0;
  const hasIpv6 = input.ipv6 === 'amazon';
  const hasEgressOnlyGateway = input.egressOnlyInternetGateway && privateSubnets.length > 0;
  const natZones = new Set(hasNatGateways ? publicSubnets.map((subnet) => subnet.zone) : []);
  const routeTableKeys = [
    ...(publicSubnets.length > 0 ? [PUBLIC_ROUTE_TABLE_KEY] : []),
    ...privateSubnets.map((subnet) => privateRouteTableKey(subnet.index)),
  ];
  // The endpoint serves the private route tables, or every route table when there are none
  const privateKeys = privateSubnets.map((subnet) => privateRouteTableKey(subnet.index));
  const endpointRouteTableKeys = privateKeys.length > 0 ? privateKeys : routeTableKeys;

  return [
    ...vpcSteps(input),
    ...subnetSteps(prefix, publicSubnets, 'public'),
    ...subnetSteps(prefix, privateSubnets, 'private'),
    ...publicRoutingSteps(prefix, publicSubnets, hasIpv6),
    ...(hasNatGateways ? natGatewaySteps(prefix, publicSubnets) : []),
    ...(hasEgressOnlyGateway
      ? [
          {
            label: STEP_LABELS.createEgressOnlyInternetGateway,
            action: {
              type: 'create-egress-only-internet-gateway',
              name: named(prefix, 'eigw'),
            },
          } satisfies PlannedStep,
        ]
      : []),
    ...privateRoutingSteps(prefix, privateSubnets, natZones, hasEgressOnlyGateway),
    ...(input.vpcEndpoints === 's3-gateway'
      ? [
          {
            label: STEP_LABELS.createS3Endpoint,
            action: {
              type: 'create-s3-endpoint',
              routeTableKeys: endpointRouteTableKeys,
              name: named(prefix, 'vpce-s3'),
            },
          } satisfies PlannedStep,
        ]
      : []),
    ...(routeTableKeys.length > 0
      ? [{ label: STEP_LABELS.verifyRouteTables, action: { type: 'verify-route-tables' } } as const]
      : []),
  ];
}
