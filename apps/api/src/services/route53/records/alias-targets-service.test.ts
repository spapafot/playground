import { APIGatewayClient, GetDomainNamesCommand } from '@aws-sdk/client-api-gateway';
import {
  ApiGatewayV2Client,
  GetDomainNamesCommand as GetHttpDomainNamesCommand,
} from '@aws-sdk/client-apigatewayv2';
import {
  CloudFrontClient,
  type DistributionSummary,
  ListDistributionsCommand,
} from '@aws-sdk/client-cloudfront';
import { DescribeVpcEndpointsCommand, EC2Client } from '@aws-sdk/client-ec2';
import {
  DescribeLoadBalancersCommand as DescribeClassicLoadBalancersCommand,
  ElasticLoadBalancingClient,
} from '@aws-sdk/client-elastic-load-balancing';
import {
  DescribeLoadBalancersCommand,
  ElasticLoadBalancingV2Client,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { Route53Client } from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createAliasTargetsService } from './alias-targets-service.js';

const mocks = {
  ec2: mockClient(EC2Client),
  loadBalancing: mockClient(ElasticLoadBalancingV2Client),
  classicLoadBalancing: mockClient(ElasticLoadBalancingClient),
  restApis: mockClient(APIGatewayClient),
  httpApis: mockClient(ApiGatewayV2Client),
  cloudFront: mockClient(CloudFrontClient),
};
const service = createAliasTargetsService({
  route53: () => new Route53Client({}),
  ec2: () => new EC2Client({}),
  loadBalancing: () => new ElasticLoadBalancingV2Client({}),
  classicLoadBalancing: () => new ElasticLoadBalancingClient({}),
  restApis: () => new APIGatewayClient({}),
  httpApis: () => new ApiGatewayV2Client({}),
  cloudFront: () => new CloudFrontClient({}),
});

beforeEach(() => {
  for (const mock of Object.values(mocks)) mock.reset();
});

describe('listTargets', () => {
  it('should offer application and classic load balancers together', async () => {
    // Arrange
    mocks.loadBalancing.on(DescribeLoadBalancersCommand).resolves({
      LoadBalancers: [
        {
          Type: 'application',
          LoadBalancerName: 'web',
          DNSName: '127.0.0.1:9900',
          CanonicalHostedZoneId: 'ZALB',
        },
        {
          Type: 'network',
          LoadBalancerName: 'tcp',
          DNSName: '127.0.0.1:9901',
          CanonicalHostedZoneId: 'ZNLB',
        },
      ],
    });
    mocks.classicLoadBalancing.on(DescribeClassicLoadBalancersCommand).resolves({
      LoadBalancerDescriptions: [
        {
          LoadBalancerName: 'old',
          DNSName: 'old.elb.localhost:9902',
          CanonicalHostedZoneNameID: 'ZELB',
        },
      ],
    });

    // Act
    const targets = await service.listTargets('application-load-balancer');
    const networkTargets = await service.listTargets('network-load-balancer');

    // Assert
    expect(targets).toEqual([
      { hostedZoneId: 'ZALB', dnsName: '127.0.0.1:9900', resourceName: 'web' },
      { hostedZoneId: 'ZELB', dnsName: 'old.elb.localhost:9902', resourceName: 'old' },
    ]);
    expect(networkTargets.map((target) => target.resourceName)).toEqual(['tcp']);
  });

  it('should offer a custom domain name that both APIs list once', async () => {
    // Arrange
    mocks.httpApis.on(GetHttpDomainNamesCommand).resolves({
      Items: [
        {
          DomainName: 'api.shop.test',
          DomainNameConfigurations: [
            { ApiGatewayDomainName: '127.0.0.1:9906', HostedZoneId: 'ZAPI' },
          ],
        },
      ],
    });
    mocks.restApis.on(GetDomainNamesCommand).resolves({
      items: [
        {
          domainName: 'api.shop.test',
          regionalDomainName: '127.0.0.1:9906',
          regionalHostedZoneId: 'ZAPI',
        },
        { domainName: 'edge.shop.test', distributionDomainName: 'd1.cloudfront.net' },
      ],
    });

    // Act
    const targets = await service.listTargets('api-gateway');

    // Assert
    expect(targets).toEqual([
      { hostedZoneId: 'ZAPI', dnsName: '127.0.0.1:9906', resourceName: 'api.shop.test' },
    ]);
  });

  it('should offer every distribution with its ID and alternate domain names', async () => {
    // Arrange
    const list = (DomainName: string, Id: string, aliases: string[], NextMarker?: string) => ({
      DistributionList: {
        IsTruncated: NextMarker !== undefined,
        NextMarker,
        Marker: '',
        MaxItems: 1,
        Quantity: 1,
        Items: [
          { Id, DomainName, Aliases: { Quantity: aliases.length, Items: aliases } },
        ] as DistributionSummary[],
      },
    });
    mocks.cloudFront
      .on(ListDistributionsCommand)
      .resolvesOnce(list('127.0.0.1:9910', 'E1SHOP', ['shop.test', 'www.shop.test'], 'next'))
      .resolves(list('127.0.0.1:9911', 'E1PLAIN', []));

    // Act
    const targets = await service.listTargets('cloudfront-distribution');

    // Assert
    expect(targets).toEqual([
      {
        hostedZoneId: 'Z2FDTNDATAQYW2',
        dnsName: '127.0.0.1:9910',
        resourceName: 'E1SHOP, shop.test, www.shop.test',
      },
      { hostedZoneId: 'Z2FDTNDATAQYW2', dnsName: '127.0.0.1:9911', resourceName: 'E1PLAIN' },
    ]);
  });

  it('should offer only the own names of a VPC endpoint', async () => {
    // Arrange
    mocks.ec2.on(DescribeVpcEndpointsCommand).resolves({
      VpcEndpoints: [
        {
          VpcEndpointId: 'vpce-1',
          DnsEntries: [
            { DnsName: 'vpce-1-a.sqs.us-east-1.vpce.amazonaws.com', HostedZoneId: 'ZVPCE' },
            { DnsName: 'sqs.us-east-1.amazonaws.com', HostedZoneId: 'ZONEIDPENDING' },
          ],
        },
      ],
    });

    // Act
    const targets = await service.listTargets('vpc-endpoint');

    // Assert
    expect(targets).toEqual([
      {
        hostedZoneId: 'ZVPCE',
        dnsName: 'vpce-1-a.sqs.us-east-1.vpce.amazonaws.com',
        resourceName: 'vpce-1',
      },
    ]);
  });
});
