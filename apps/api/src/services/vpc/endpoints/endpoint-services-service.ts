import {
  DescribeVpcEndpointServicesCommand,
  type EC2Client,
  type ServiceDetail,
} from '@aws-sdk/client-ec2';

const IPV6_ADDRESS_TYPE = 'ipv6';

/** A service an endpoint can connect to. S3 is listed twice, as a Gateway and as an Interface. */
export interface EndpointServiceOption {
  serviceName: string;
  /** "Gateway", "Interface" or "GatewayLoadBalancer". */
  serviceType: string | null;
  /** "amazon", or the account that offers the service. */
  owner: string | null;
  hasPrivateDnsName: boolean;
  supportsPolicy: boolean;
  supportsIpv6: boolean;
  availabilityZones: string[];
}

function toServiceOption(service: ServiceDetail): EndpointServiceOption {
  return {
    serviceName: service.ServiceName ?? '',
    serviceType: service.ServiceType?.[0]?.ServiceType ?? null,
    owner: service.Owner ?? null,
    hasPrivateDnsName: Boolean(service.PrivateDnsName),
    supportsPolicy: service.VpcEndpointPolicySupported ?? false,
    supportsIpv6: (service.SupportedIpAddressTypes ?? []).includes(IPV6_ADDRESS_TYPE),
    availabilityZones: service.AvailabilityZones ?? [],
  };
}

/** Every service of the Region, or the one with this name; an unknown name is an error. */
export async function listEndpointServices(
  client: EC2Client,
  serviceName?: string,
): Promise<EndpointServiceOption[]> {
  const services: EndpointServiceOption[] = [];
  let nextToken: string | undefined;
  // The SDK has no paginator for this call
  do {
    const output = await client.send(
      new DescribeVpcEndpointServicesCommand({
        ServiceNames: serviceName ? [serviceName] : undefined,
        NextToken: nextToken,
      }),
    );
    services.push(...(output.ServiceDetails ?? []).map(toServiceOption));
    nextToken = output.NextToken || undefined;
  } while (nextToken);
  return services;
}
