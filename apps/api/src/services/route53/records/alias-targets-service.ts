import { paginateGetDomainNames } from '@aws-sdk/client-api-gateway';
import { GetDomainNamesCommand } from '@aws-sdk/client-apigatewayv2';
import { paginateDescribeVpcEndpoints } from '@aws-sdk/client-ec2';
import { paginateDescribeLoadBalancers as paginateClassicLoadBalancers } from '@aws-sdk/client-elastic-load-balancing';
import {
  type LoadBalancer,
  LoadBalancerTypeEnum,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { z } from 'zod';
import { listDistributionSummaries } from '../../cloudfront/distributions/distribution-store.js';
import type { Route53Context } from '../route53-context.js';

/** The kinds of resources that an alias record can point to and Playground can list. */
const ALIAS_KINDS = [
  'api-gateway',
  'cloudfront-distribution',
  'application-load-balancer',
  'network-load-balancer',
  's3-website',
  'vpc-endpoint',
] as const;

export type AliasKind = (typeof ALIAS_KINDS)[number];
export const aliasKindSchema = z.object({ kind: z.enum(ALIAS_KINDS) });

export interface AliasTargetOption {
  hostedZoneId: string;
  dnsName: string;
  /** What tells the resource apart, besides its DNS name. */
  resourceName: string | null;
}

/** Fixed by AWS for each Region: every website of S3 in us-east-1 has this one endpoint. */
const S3_WEBSITE_TARGET: AliasTargetOption = {
  hostedZoneId: 'Z3AQBSTGFYJSTF',
  dnsName: 's3-website-us-east-1.amazonaws.com',
  resourceName: null,
};

/** Fixed by AWS for every distribution. */
const CLOUDFRONT_ZONE_ID = 'Z2FDTNDATAQYW2';

/** A target without both of its parts can't be saved, for example one that is still being made. */
function toOption(
  hostedZoneId: string | undefined,
  dnsName: string | undefined,
  resourceName: string | undefined,
): AliasTargetOption[] {
  return hostedZoneId && dnsName
    ? [{ hostedZoneId, dnsName, resourceName: resourceName ?? null }]
    : [];
}

export function createAliasTargetsService(context: Omit<Route53Context, 'kms' | 'cloudWatch'>) {
  async function listLoadBalancers(type: LoadBalancer['Type']): Promise<AliasTargetOption[]> {
    const targets: AliasTargetOption[] = [];
    for await (const page of paginateDescribeLoadBalancers(
      { client: context.loadBalancing() },
      {},
    )) {
      const ofType = (page.LoadBalancers ?? []).filter((balancer) => balancer.Type === type);
      targets.push(
        ...ofType.flatMap((balancer) =>
          toOption(balancer.CanonicalHostedZoneId, balancer.DNSName, balancer.LoadBalancerName),
        ),
      );
    }
    return targets;
  }

  async function listClassicLoadBalancers(): Promise<AliasTargetOption[]> {
    const targets: AliasTargetOption[] = [];
    for await (const page of paginateClassicLoadBalancers(
      { client: context.classicLoadBalancing() },
      {},
    )) {
      targets.push(
        ...(page.LoadBalancerDescriptions ?? []).flatMap((balancer) =>
          toOption(balancer.CanonicalHostedZoneNameID, balancer.DNSName, balancer.LoadBalancerName),
        ),
      );
    }
    return targets;
  }

  async function listDistributions(): Promise<AliasTargetOption[]> {
    const distributions = await listDistributionSummaries(context.cloudFront());
    return distributions.flatMap(({ Id = '', DomainName, Aliases }) =>
      // The record needs the name of an alternate domain name, so that the user has to see them
      toOption(CLOUDFRONT_ZONE_ID, DomainName, [Id, ...(Aliases?.Items ?? [])].join(', ')),
    );
  }

  /** Custom domain names of both kinds of APIs. API Gateway lists some of them for both. */
  async function listApiDomainNames(): Promise<AliasTargetOption[]> {
    const targets: AliasTargetOption[] = [];
    let nextToken: string | undefined;
    do {
      const page = await context
        .httpApis()
        .send(new GetDomainNamesCommand({ NextToken: nextToken }));
      for (const domain of page.Items ?? []) {
        const configuration = domain.DomainNameConfigurations?.[0];
        targets.push(
          ...toOption(
            configuration?.HostedZoneId,
            configuration?.ApiGatewayDomainName,
            domain.DomainName,
          ),
        );
      }
      nextToken = page.NextToken;
    } while (nextToken);
    for await (const page of paginateGetDomainNames({ client: context.restApis() }, {})) {
      targets.push(
        ...(page.items ?? []).flatMap((domain) =>
          toOption(domain.regionalHostedZoneId, domain.regionalDomainName, domain.domainName),
        ),
      );
    }
    return [...new Map(targets.map((target) => [target.dnsName, target])).values()];
  }

  async function listVpcEndpoints(): Promise<AliasTargetOption[]> {
    const targets: AliasTargetOption[] = [];
    for await (const page of paginateDescribeVpcEndpoints({ client: context.ec2() }, {})) {
      targets.push(
        ...(page.VpcEndpoints ?? []).flatMap((endpoint) =>
          // The endpoint's own names. The private names of the service belong to no zone here
          (endpoint.DnsEntries ?? [])
            .filter((entry) => entry.DnsName?.startsWith('vpce-'))
            .flatMap((entry) =>
              toOption(entry.HostedZoneId, entry.DnsName, endpoint.VpcEndpointId),
            ),
        ),
      );
    }
    return targets;
  }

  async function listTargets(kind: AliasKind): Promise<AliasTargetOption[]> {
    switch (kind) {
      case 'api-gateway':
        return listApiDomainNames();
      case 'cloudfront-distribution':
        return listDistributions();
      case 'application-load-balancer':
        return (
          await Promise.all([
            listLoadBalancers(LoadBalancerTypeEnum.APPLICATION),
            listClassicLoadBalancers(),
          ])
        ).flat();
      case 'network-load-balancer':
        return listLoadBalancers(LoadBalancerTypeEnum.NETWORK);
      case 's3-website':
        return [S3_WEBSITE_TARGET];
      case 'vpc-endpoint':
        return listVpcEndpoints();
    }
  }

  return { listTargets };
}

export type AliasTargetsService = ReturnType<typeof createAliasTargetsService>;
