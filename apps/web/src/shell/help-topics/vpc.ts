import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/vpc/latest/userguide/what-is-amazon-vpc.html',
  topics: {
    'Your VPCs': `
      A VPC is a virtual network of your own in the Region. Its resources reach each other with
      private addresses. Subnets, route tables and gateways decide what they can reach outside.
    `,
    'VPC details': `
      The ranges of addresses, the DNS settings, the DHCP options and the main route table and
      network ACL of the VPC.
    `,
    'Create VPC': `
      Create only the VPC, or a VPC with subnets, route tables, an internet gateway and NAT gateways
      in one step. The preview shows what will be created.
    `,
    'Resources to create': `
      VPC only creates an empty network. VPC and more also creates subnets, route tables, gateways
      and endpoints that fit together.
    `,
    'Name tag auto-generation': `
      The console uses this text for the names of all resources that it creates here, for example
      project-vpc and project-subnet-public1.
    `,
    'IPv4 CIDR block': `
      The range of private IPv4 addresses, for example 10.0.0.0/16. It has to be between /16 and
      /28. Choose one that does not overlap with networks that you want to connect later.
    `,
    'IPv4 VPC CIDR block': `
      The range of the VPC from which the subnet takes its addresses. A VPC can have more than one.
    `,
    'IPv6 CIDR block': `
      IPv6 addresses are public addresses. Amazon can give you a /56 range for a VPC. A subnet gets
      a part of it.
    `,
    'IPv6 VPC CIDR block': `
      The IPv6 range of the VPC from which the subnet takes its addresses.
    `,
    Tenancy: `
      Default lets each instance choose its hardware. Dedicated runs every instance of the VPC on
      hardware that only your account uses, which costs more.
    `,
    'VPC encryption control': `
      Watches or enforces the encryption of traffic inside the VPC. In monitor mode you see which
      resources do not encrypt. In enforce mode such resources are not allowed.
    `,
    'VPC encryption controls': `
      An encryption control watches or enforces the encryption of traffic inside one VPC. In monitor
      mode you see which resources do not encrypt. In enforce mode such resources are not allowed.
    `,
    'Number of Availability Zones': `
      The subnets are spread over this many zones. Use at least two for applications that have to
      survive the failure of one zone.
    `,
    'Number of public subnets': `
      A public subnet has a route to the internet gateway. Put resources in it that the internet has
      to reach, such as load balancers.
    `,
    'Number of private subnets': `
      A private subnet has no route to the internet gateway. Put databases and application servers
      in it.
    `,
    'NAT gateways': `
      A NAT gateway lets resources in private subnets open connections to the internet, while nobody
      can connect to them from there. You pay per hour and for the data. Use one in each zone for
      high availability.
    `,
    'Create NAT gateway': `
      A public NAT gateway needs a public subnet and an Elastic IP address. A private one connects
      to other networks without the internet. Add a route to it in the route table of the private
      subnets.
    `,
    'VPC endpoints': `
      Connects the VPC with AWS services without the internet. A gateway endpoint for S3 or DynamoDB
      costs nothing and saves traffic through a NAT gateway.
    `,
    Endpoints: `
      An endpoint connects the VPC privately with an AWS service or with a service of another
      account. An interface endpoint is a network interface in your subnets. A gateway endpoint is a
      target in your route tables.
    `,
    'Create endpoint': `
      Choose the service, the VPC and the subnets or route tables. The security groups of an
      interface endpoint have to allow HTTPS from the VPC. The policy limits what can be done
      through the endpoint.
    `,
    'Endpoint services': `
      An endpoint service offers your own application to other VPCs and accounts with AWS
      PrivateLink. It stands behind a Network or a Gateway Load Balancer.
    `,
    'DNS options': `
      With both options on, instances with a public address get a public host name, and the DNS
      server of Amazon answers inside the VPC. Private host names of endpoints need both.
    `,
    'Enable DNS resolution': `
      The DNS server of Amazon answers queries inside the VPC. Its address is the first address of
      the VPC range plus two, for example 10.0.0.2. Without it you need a DNS server of your own.
    `,
    'Enable DNS hostnames': `
      Instances with a public IPv4 address get a public DNS name. It needs DNS resolution.
    `,
    'DNS64 settings': `
      For subnets with only IPv6: the DNS server returns an IPv6 address for a name that has only
      IPv4. A NAT gateway then translates the traffic.
    `,
    'Resource-based name (RBN) settings': `
      Decides whether new instances of the subnet get a host name with their IP address or with
      their instance ID, and which DNS records exist for it.
    `,
    'Auto-assign IP settings': `
      New instances of the subnet get a public IPv4 or an IPv6 address by themselves. An instance
      can decide otherwise when it is launched.
    `,
    Subnets: `
      A subnet is a part of the range of a VPC in one Availability Zone. It is public when its route
      table has a route to an internet gateway. AWS keeps five addresses of each subnet for itself.
    `,
    'Create subnet': `
      Choose the VPC, a zone and a range of addresses that no other subnet of the VPC uses. You can
      create several subnets at once.
    `,
    'Availability Zone': `
      The place inside the Region for the resource. Spread your subnets over several zones, so that
      a failure of one does not stop your application.
    `,
    'Route tables': `
      A route table says where traffic goes: each route has a destination and a target. The most
      specific route wins. Each subnet uses one table, by default the main table of the VPC.
    `,
    'Route table details': `
      The VPC of the table, whether it is the main table, and the subnets and gateways that use it.
    `,
    'Create route table': `
      A new table has only the route for traffic inside the VPC. Add routes and associate subnets
      afterwards.
    `,
    'Resource map': `
      Shows how the subnets, route tables and gateways of the VPC are connected. Point at one to see
      the way that its traffic takes.
    `,
    'Internet gateways': `
      An internet gateway connects a VPC with the internet. A VPC can have one. It also needs a
      route in the route table, and the resources need public addresses.
    `,
    'Create internet gateway': `
      Create the gateway, attach it to a VPC and add a route for 0.0.0.0/0 to the route table of the
      public subnets.
    `,
    'Egress-only internet gateway': `
      Lets resources with IPv6 addresses open connections to the internet, while nobody can connect
      to them from there. It is the counterpart of a NAT gateway for IPv6. The gateway itself costs
      nothing, but you pay for the data.
    `,
    'Egress-only internet gateways': `
      Lets resources with IPv6 addresses open connections to the internet, while nobody can connect
      to them from there. It is the counterpart of a NAT gateway for IPv6. The gateway itself costs
      nothing, but you pay for the data.
    `,
    'Network ACLs': `
      A network ACL is a firewall for a whole subnet. Its rules are checked in the order of their
      numbers and can allow or deny. It does not remember connections, so the answers need a rule
      too.
    `,
    'Create network ACL': `
      A new network ACL denies all traffic until you add rules. A subnet always has exactly one
      network ACL.
    `,
    'Create flow log': `
      A flow log records the connections of a VPC, a subnet or a network interface: who talked to
      whom, and whether it was accepted. The flow log of a transit gateway records what the gateway
      carries. It writes to CloudWatch Logs, S3 or Data Firehose. It does not record the content.
    `,
    'DHCP option sets': `
      The settings that instances get when they join the network, such as the DNS servers and the
      domain name. A set cannot be changed: create a new one and give it to the VPC.
    `,
    'Peering connections': `
      Connects two VPCs, so that their resources reach each other with private addresses. The ranges
      must not overlap. Both sides have to add routes. Traffic cannot go on to a third VPC.
    `,
    'Managed prefix lists': `
      A list of ranges with one name, for use in security groups and route tables. Change the list
      once instead of every rule. AWS keeps lists for services such as S3 and CloudFront.
    `,
    'Security groups': `
      A security group is a virtual firewall for resources of the VPC. Its rules only allow traffic,
      and it remembers connections.
    `,
    'Elastic IP addresses': `
      A public IPv4 address that belongs to your account until you release it.
    `,
    'Client VPN endpoints': `
      Lets people connect to the VPC from their computer with OpenVPN. They sign in with a
      certificate, Active Directory or SAML.
    `,
    'Customer gateways': `
      Describes the router on your side of a Site-to-Site VPN connection: its public address or
      certificate, and its BGP number.
    `,
    'Virtual private gateways': `
      The AWS side of a Site-to-Site VPN connection, attached to one VPC. For several VPCs, use a
      transit gateway.
    `,
    'Site-to-Site VPN connections': `
      An encrypted connection between your own network and AWS, with two tunnels for high
      availability. Download the configuration for your router after you create it.
    `,
    'Transit gateways': `
      A transit gateway is a hub that connects many VPCs and networks of your own, instead of a
      peering connection between each pair.
    `,
    'Transit gateway attachments': `
      Connects a VPC, a VPN, a Direct Connect gateway or another transit gateway with the hub.
    `,
    'Transit gateway route tables': `
      Decides which attachments can reach each other. An attachment uses one table for its traffic,
      and can announce its routes to several.
    `,
    'Route servers': `
      A route server learns routes with BGP from appliances in the VPC and changes the route tables
      when one of them fails.
    `,
    'Traffic mirror filters': `
      Decides which packets are copied, by direction, protocol, port and address.
    `,
    'Traffic mirror sessions': `
      Copies the packets of a network interface to a target, for example for an analysis of the
      security. The session number decides which session comes first when an interface has several.
    `,
    'Traffic mirror targets': `
      Where the copied packets go: a network interface, or a Network or Gateway Load Balancer.
    `,
  },
};
