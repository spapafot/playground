import {
  CreateCustomerGatewayCommand,
  type CustomerGateway,
  DeleteCustomerGatewayCommand,
  DescribeCustomerGatewaysCommand,
  type EC2Client,
  GatewayType,
} from '@aws-sdk/client-ec2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { notFoundError, VpcRequestError } from '../vpc-errors.js';
import { nameTagSpecifications } from '../vpc-tags.js';

/** Larger ASNs travel in BgpAsnExtended. */
const MAX_BGP_ASN = 2_147_483_647;

export interface CustomerGatewaySummary {
  customerGatewayId: string;
  name: string | null;
  state: string | null;
  type: string | null;
  bgpAsn: string | null;
  ipAddress: string | null;
  certificateArn: string | null;
  deviceName: string | null;
  tags: Ec2Tag[];
}

export interface CreateCustomerGatewayInput {
  name?: string;
  bgpAsn: number;
  ipAddress?: string;
  certificateArn?: string;
  deviceName?: string;
  tags: Ec2Tag[];
}

export function toCustomerGatewaySummary(gateway: CustomerGateway): CustomerGatewaySummary {
  return {
    customerGatewayId: gateway.CustomerGatewayId ?? '',
    name: nameFromTags(gateway.Tags),
    state: gateway.State ?? null,
    type: gateway.Type ?? null,
    bgpAsn: gateway.BgpAsn ?? gateway.BgpAsnExtended ?? null,
    ipAddress: gateway.IpAddress ?? null,
    certificateArn: gateway.CertificateArn ?? null,
    deviceName: gateway.DeviceName ?? null,
    tags: toTags(gateway.Tags),
  };
}

/** Deleted gateways stay listed. DescribeCustomerGateways has no pages. */
export async function listCustomerGateways(client: EC2Client): Promise<CustomerGatewaySummary[]> {
  const output = await client.send(new DescribeCustomerGatewaysCommand({}));
  return (output.CustomerGateways ?? []).map(toCustomerGatewaySummary);
}

export async function getCustomerGateway(
  client: EC2Client,
  gatewayId: string,
): Promise<CustomerGatewaySummary> {
  const output = await client.send(
    new DescribeCustomerGatewaysCommand({ CustomerGatewayIds: [gatewayId] }),
  );
  const gateway = output.CustomerGateways?.[0];
  if (!gateway) {
    throw notFoundError('InvalidCustomerGatewayID.NotFound', 'customer gateway', gatewayId);
  }
  return toCustomerGatewaySummary(gateway);
}

/**
 * EC2 answers the settings of an existing gateway with that gateway and drops the new name and
 * tags, so an ID that was there before is refused instead of reported as created.
 */
export async function createCustomerGateway(
  client: EC2Client,
  input: CreateCustomerGatewayInput,
): Promise<CustomerGatewaySummary> {
  const existing = await listCustomerGateways(client);
  const isExtended = input.bgpAsn > MAX_BGP_ASN;
  const output = await client.send(
    new CreateCustomerGatewayCommand({
      Type: GatewayType.ipsec_1,
      BgpAsn: isExtended ? undefined : input.bgpAsn,
      BgpAsnExtended: isExtended ? input.bgpAsn : undefined,
      IpAddress: input.ipAddress,
      CertificateArn: input.certificateArn,
      DeviceName: input.deviceName,
      TagSpecifications: nameTagSpecifications('customer-gateway', input.name, input.tags),
    }),
  );
  if (!output.CustomerGateway) throw new Error('CreateCustomerGateway returned no gateway.');
  const gateway = toCustomerGatewaySummary(output.CustomerGateway);
  if (existing.some(({ customerGatewayId }) => customerGatewayId === gateway.customerGatewayId)) {
    throw new VpcRequestError(
      'CustomerGatewayAlreadyExists',
      `The customer gateway ${gateway.customerGatewayId} has the same settings.`,
    );
  }
  return gateway;
}

/** EC2 refuses it while a VPN connection uses the gateway. */
export async function deleteCustomerGateway(client: EC2Client, gatewayId: string): Promise<void> {
  await client.send(new DeleteCustomerGatewayCommand({ CustomerGatewayId: gatewayId }));
}
