import {
  CreateTransitGatewayCommand,
  DeleteTransitGatewayCommand,
  DescribeTransitGatewaysCommand,
  DescribeVpnConnectionsCommand,
  type EC2Client,
  ModifyTransitGatewayCommand,
  paginateDescribeTransitGateways,
  type TransitGateway,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toIsoTime, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError, VpcRequestError } from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import { isSupported, toSupportValue } from './support-values.js';

const GONE_STATES: ReadonlySet<string | undefined> = new Set(['deleting', 'deleted']);

/** The options that the create and the modify form share. */
export interface TransitGatewayOptions {
  dnsSupport: boolean;
  vpnEcmpSupport: boolean;
  securityGroupReferencing: boolean;
  /** New attachments join the default association route table. */
  defaultRouteTableAssociation: boolean;
  /** New attachments propagate to the default propagation route table. */
  defaultRouteTablePropagation: boolean;
  cidrBlocks: string[];
}

export interface TransitGatewaySummary extends TransitGatewayOptions {
  transitGatewayId: string;
  arn: string | null;
  name: string | null;
  state: string | null;
  description: string | null;
  ownerId: string | null;
  amazonSideAsn: number | null;
  associationDefaultRouteTableId: string | null;
  propagationDefaultRouteTableId: string | null;
  /** "enabled", "disabled", "enabling" or "disabling". */
  encryptionState: string | null;
  creationTime: string | null;
  tags: Ec2Tag[];
}

export interface CreateTransitGatewayInput extends TransitGatewayOptions {
  name?: string;
  description?: string;
  /** Amazon's default ASN when it is left out. */
  amazonSideAsn?: number;
  tags: Ec2Tag[];
}

export interface UpdateTransitGatewayInput extends TransitGatewayOptions {
  description: string;
  amazonSideAsn: number;
  encryptionSupport: boolean;
  /** Which table is the default when its option is on. EC2 keeps its choice without one. */
  associationDefaultRouteTableId?: string;
  propagationDefaultRouteTableId?: string;
}

function toSummary(gateway: TransitGateway): TransitGatewaySummary {
  const options = gateway.Options;
  return {
    transitGatewayId: gateway.TransitGatewayId ?? '',
    arn: gateway.TransitGatewayArn ?? null,
    name: nameFromTags(gateway.Tags),
    state: gateway.State ?? null,
    description: gateway.Description ?? null,
    ownerId: gateway.OwnerId ?? null,
    amazonSideAsn: options?.AmazonSideAsn ?? null,
    dnsSupport: isSupported(options?.DnsSupport),
    vpnEcmpSupport: isSupported(options?.VpnEcmpSupport),
    securityGroupReferencing: isSupported(options?.SecurityGroupReferencingSupport),
    defaultRouteTableAssociation: isSupported(options?.DefaultRouteTableAssociation),
    associationDefaultRouteTableId: options?.AssociationDefaultRouteTableId ?? null,
    defaultRouteTablePropagation: isSupported(options?.DefaultRouteTablePropagation),
    propagationDefaultRouteTableId: options?.PropagationDefaultRouteTableId ?? null,
    cidrBlocks: options?.TransitGatewayCidrBlocks ?? [],
    encryptionState: options?.EncryptionSupport?.EncryptionState ?? null,
    creationTime: toIsoTime(gateway.CreationTime),
    tags: toTags(gateway.Tags),
  };
}

function toOptionValues(options: TransitGatewayOptions) {
  return {
    DnsSupport: toSupportValue(options.dnsSupport),
    VpnEcmpSupport: toSupportValue(options.vpnEcmpSupport),
    SecurityGroupReferencingSupport: toSupportValue(options.securityGroupReferencing),
    DefaultRouteTableAssociation: toSupportValue(options.defaultRouteTableAssociation),
    DefaultRouteTablePropagation: toSupportValue(options.defaultRouteTablePropagation),
  };
}

/** Deleted transit gateways stay listed for a while. */
export async function listTransitGateways(client: EC2Client): Promise<TransitGatewaySummary[]> {
  const gateways = await collect(
    paginateDescribeTransitGateways({ client }, {}),
    (page) => page.TransitGateways,
  );
  return gateways.map(toSummary);
}

export async function getTransitGateway(
  client: EC2Client,
  gatewayId: string,
): Promise<TransitGatewaySummary> {
  const output = await client.send(
    new DescribeTransitGatewaysCommand({ TransitGatewayIds: [gatewayId] }),
  );
  const gateway = output.TransitGateways?.[0];
  if (!gateway) {
    throw notFoundError('InvalidTransitGatewayID.NotFound', 'transit gateway', gatewayId);
  }
  return toSummary(gateway);
}

export async function createTransitGateway(
  client: EC2Client,
  input: CreateTransitGatewayInput,
): Promise<TransitGatewaySummary> {
  const output = await client.send(
    new CreateTransitGatewayCommand({
      Description: input.description || undefined,
      Options: {
        ...toOptionValues(input),
        AmazonSideAsn: input.amazonSideAsn,
        TransitGatewayCidrBlocks: input.cidrBlocks.length > 0 ? input.cidrBlocks : undefined,
      },
      TagSpecifications: nameTagSpecifications('transit-gateway', input.name, input.tags),
    }),
  );
  if (!output.TransitGateway) throw new Error('CreateTransitGateway returned no gateway.');
  return toSummary(output.TransitGateway);
}

export async function updateTransitGateway(
  client: EC2Client,
  gatewayId: string,
  input: UpdateTransitGatewayInput,
): Promise<void> {
  const current = await getTransitGateway(client, gatewayId);
  const added = input.cidrBlocks.filter((cidr) => !current.cidrBlocks.includes(cidr));
  const removed = current.cidrBlocks.filter((cidr) => !input.cidrBlocks.includes(cidr));
  const isEncrypted = current.encryptionState?.startsWith('enabl') ?? false;
  await client.send(
    new ModifyTransitGatewayCommand({
      TransitGatewayId: gatewayId,
      Description: input.description,
      Options: {
        ...toOptionValues(input),
        AmazonSideAsn: input.amazonSideAsn,
        AssociationDefaultRouteTableId: input.associationDefaultRouteTableId,
        PropagationDefaultRouteTableId: input.propagationDefaultRouteTableId,
        AddTransitGatewayCidrBlocks: added.length > 0 ? added : undefined,
        RemoveTransitGatewayCidrBlocks: removed.length > 0 ? removed : undefined,
        EncryptionSupport:
          input.encryptionSupport === isEncrypted
            ? undefined
            : toSupportValue(input.encryptionSupport),
      },
    }),
  );
}

/** The emulator would delete the gateway under a VPN connection, which then has no target. */
async function assertNoVpnConnection(client: EC2Client, gatewayId: string): Promise<void> {
  const { VpnConnections: connections = [] } = await client.send(
    new DescribeVpnConnectionsCommand({}),
  );
  const user = connections.find(
    ({ TransitGatewayId, State }) => TransitGatewayId === gatewayId && !GONE_STATES.has(State),
  );
  if (user) {
    throw new VpcRequestError(
      'DependencyViolation',
      `The transit gateway is used by the VPN connection ${user.VpnConnectionId}. Delete the connection first.`,
    );
  }
}

/** Its route tables go with it. EC2 refuses while an attachment is left. */
export async function deleteTransitGateway(client: EC2Client, gatewayId: string): Promise<void> {
  await assertNoVpnConnection(client, gatewayId);
  await client.send(new DeleteTransitGatewayCommand({ TransitGatewayId: gatewayId }));
}
