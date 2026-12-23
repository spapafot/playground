import {
  CreateVpcEndpointServiceConfigurationCommand,
  DeleteVpcEndpointServiceConfigurationsCommand,
  DescribeVpcEndpointServiceConfigurationsCommand,
  type EC2Client,
  ModifyVpcEndpointServiceConfigurationCommand,
  paginateDescribeVpcEndpointServiceConfigurations,
  type ServiceConfiguration,
  StartVpcEndpointServicePrivateDnsVerificationCommand,
} from '@aws-sdk/client-ec2';
import type { ElasticLoadBalancingV2Client } from '@aws-sdk/client-elastic-load-balancing-v2';
import { type Ec2Tag, nameFromTags, toTags } from '../../ec2/ec2-mappers.js';
import { editedList, type ListEdit, pendingEdit } from '../list-edits.js';
import {
  assertAllDeleted,
  invalidInputError,
  notFoundError,
  VpcRequestError,
} from '../vpc-errors.js';
import { collect } from '../vpc-pages.js';
import { nameTagSpecifications } from '../vpc-tags.js';
import {
  checkLoadBalancers,
  listServiceLoadBalancers,
  type LoadBalancerType,
  type ServiceLoadBalancer,
} from './load-balancers-service.js';

const CONNECTIONS_LEFT_CODE = 'ExistingVpcEndpointConnections';
const GATEWAY_SERVICE_TYPE = 'GatewayLoadBalancer';

export type ServiceIpAddressType = 'ipv4' | 'ipv6';

/** The TXT record that proves who owns the domain of the private DNS name. */
export interface PrivateDnsVerification {
  /** "pendingVerification", "verified" or "failed". */
  state: string | null;
  type: string | null;
  name: string | null;
  value: string | null;
}

export interface EndpointServiceSummary {
  serviceId: string;
  name: string | null;
  serviceName: string | null;
  /** "Interface" (Network Load Balancers) or "GatewayLoadBalancer". */
  serviceType: string | null;
  state: string | null;
  availabilityZones: string[];
  acceptanceRequired: boolean;
  loadBalancerArns: string[];
  supportedIpAddressTypes: string[];
  privateDnsName: string | null;
  privateDnsVerification: PrivateDnsVerification | null;
  tags: Ec2Tag[];
}

export function toEndpointServiceSummary(service: ServiceConfiguration): EndpointServiceSummary {
  const verification = service.PrivateDnsNameConfiguration;
  return {
    serviceId: service.ServiceId ?? '',
    name: nameFromTags(service.Tags),
    serviceName: service.ServiceName ?? null,
    serviceType: service.ServiceType?.[0]?.ServiceType ?? null,
    state: service.ServiceState ?? null,
    availabilityZones: service.AvailabilityZones ?? [],
    acceptanceRequired: service.AcceptanceRequired ?? false,
    loadBalancerArns: [
      ...(service.NetworkLoadBalancerArns ?? []),
      ...(service.GatewayLoadBalancerArns ?? []),
    ],
    supportedIpAddressTypes: service.SupportedIpAddressTypes ?? [],
    privateDnsName: service.PrivateDnsName || null,
    privateDnsVerification:
      service.PrivateDnsName && verification
        ? {
            state: verification.State ?? null,
            type: verification.Type ?? null,
            name: verification.Name ?? null,
            value: verification.Value ?? null,
          }
        : null,
    tags: toTags(service.Tags),
  };
}

export async function listEndpointServices(client: EC2Client): Promise<EndpointServiceSummary[]> {
  const services = await collect(
    paginateDescribeVpcEndpointServiceConfigurations({ client }, {}),
    (page) => page.ServiceConfigurations,
  );
  return services.map(toEndpointServiceSummary);
}

export async function getEndpointService(
  client: EC2Client,
  serviceId: string,
): Promise<EndpointServiceSummary> {
  const output = await client.send(
    new DescribeVpcEndpointServiceConfigurationsCommand({ ServiceIds: [serviceId] }),
  );
  const service = output.ServiceConfigurations?.[0];
  if (!service) {
    throw notFoundError('InvalidVpcEndpointServiceId.NotFound', 'endpoint service', serviceId);
  }
  return toEndpointServiceSummary(service);
}

interface Clients {
  ec2: EC2Client;
  elbv2: ElasticLoadBalancingV2Client;
}

/** The load balancers an endpoint service can use, with the ones that are taken. */
export async function listLoadBalancers({ ec2, elbv2 }: Clients): Promise<ServiceLoadBalancer[]> {
  return listServiceLoadBalancers(elbv2, await listEndpointServices(ec2));
}

function assertPrivateDnsAllowed(type: LoadBalancerType | null): void {
  if (type !== 'gateway') return;
  throw new VpcRequestError(
    'InvalidParameterCombination',
    'Only a service on Network Load Balancers has a private DNS name.',
  );
}

export interface CreateEndpointServiceInput {
  name?: string;
  loadBalancerArns: string[];
  acceptanceRequired: boolean;
  privateDnsName?: string;
  supportedIpAddressTypes: ServiceIpAddressType[];
  tags: Ec2Tag[];
}

export async function createEndpointService(
  clients: Clients,
  input: CreateEndpointServiceInput,
): Promise<EndpointServiceSummary> {
  const { loadBalancerArns, supportedIpAddressTypes, privateDnsName } = input;
  const type = checkLoadBalancers(await listLoadBalancers(clients), {
    loadBalancerArns,
    supportedIpAddressTypes,
    serviceId: null,
    currentArns: [],
  });
  if (privateDnsName) assertPrivateDnsAllowed(type);
  const output = await clients.ec2.send(
    new CreateVpcEndpointServiceConfigurationCommand({
      NetworkLoadBalancerArns: type === 'network' ? loadBalancerArns : undefined,
      GatewayLoadBalancerArns: type === 'gateway' ? loadBalancerArns : undefined,
      AcceptanceRequired: input.acceptanceRequired,
      PrivateDnsName: privateDnsName,
      SupportedIpAddressTypes: supportedIpAddressTypes,
      TagSpecifications: nameTagSpecifications('vpc-endpoint-service', input.name, input.tags),
    }),
  );
  if (!output.ServiceConfiguration) {
    throw new Error('CreateVpcEndpointServiceConfiguration returned no service.');
  }
  return toEndpointServiceSummary(output.ServiceConfiguration);
}

/** The settings of the "Modify ..." actions; only what changes is sent. */
export interface UpdateEndpointServiceInput {
  loadBalancerArns?: ListEdit;
  acceptanceRequired?: boolean;
  /** null removes the name. */
  privateDnsName?: string | null;
  supportedIpAddressTypes?: ListEdit<ServiceIpAddressType>;
}

/** Reads the current service first, to check the load balancers and address types it ends up with. */
export async function updateEndpointService(
  clients: Clients,
  serviceId: string,
  input: UpdateEndpointServiceInput,
): Promise<void> {
  const current = await getEndpointService(clients.ec2, serviceId);
  const arns = editedList(current.loadBalancerArns, input.loadBalancerArns);
  const addressTypes = editedList(current.supportedIpAddressTypes, input.supportedIpAddressTypes);
  if (arns.length === 0) throw invalidInputError('An endpoint service needs a load balancer.');
  if (addressTypes.length === 0) {
    throw invalidInputError('An endpoint service needs an IP address type.');
  }
  const currentType = current.serviceType === GATEWAY_SERVICE_TYPE ? 'gateway' : 'network';
  if (input.loadBalancerArns || input.supportedIpAddressTypes) {
    const type = checkLoadBalancers(await listLoadBalancers(clients), {
      loadBalancerArns: arns,
      supportedIpAddressTypes: addressTypes,
      serviceId,
      currentArns: current.loadBalancerArns,
    });
    if (type !== null && type !== currentType) {
      throw invalidInputError('An endpoint service keeps the type of its load balancers.');
    }
  }
  if (input.privateDnsName) assertPrivateDnsAllowed(currentType);
  const { add: added, remove: removed } = pendingEdit(
    current.loadBalancerArns,
    input.loadBalancerArns,
  );
  const types = pendingEdit(current.supportedIpAddressTypes, input.supportedIpAddressTypes);
  await clients.ec2.send(
    new ModifyVpcEndpointServiceConfigurationCommand({
      ServiceId: serviceId,
      ...(currentType === 'gateway'
        ? { AddGatewayLoadBalancerArns: added, RemoveGatewayLoadBalancerArns: removed }
        : { AddNetworkLoadBalancerArns: added, RemoveNetworkLoadBalancerArns: removed }),
      AcceptanceRequired: input.acceptanceRequired,
      PrivateDnsName: input.privateDnsName ?? undefined,
      RemovePrivateDnsName: input.privateDnsName === null || undefined,
      AddSupportedIpAddressTypes: types.add,
      RemoveSupportedIpAddressTypes: types.remove,
    }),
  );
}

export async function verifyPrivateDnsName(client: EC2Client, serviceId: string): Promise<void> {
  await client.send(
    new StartVpcEndpointServicePrivateDnsVerificationCommand({ ServiceId: serviceId }),
  );
}

export async function deleteEndpointService(client: EC2Client, serviceId: string): Promise<void> {
  const output = await client.send(
    new DeleteVpcEndpointServiceConfigurationsCommand({ ServiceIds: [serviceId] }),
  );
  const [failure] = output.Unsuccessful ?? [];
  // EC2 asks to reject the connections, which the emulator refuses for an accepted one
  if (failure?.Error?.Code === CONNECTIONS_LEFT_CODE) {
    throw new VpcRequestError(
      CONNECTIONS_LEFT_CODE,
      `The endpoint service '${serviceId}' still has endpoint connections. Reject the pending ones and delete the endpoints of the accepted ones first.`,
    );
  }
  assertAllDeleted(output.Unsuccessful, 'endpoint service');
}
