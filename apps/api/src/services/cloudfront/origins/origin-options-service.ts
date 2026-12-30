import { paginateGetRestApis } from '@aws-sdk/client-api-gateway';
import { GetApisCommand } from '@aws-sdk/client-apigatewayv2';
import { paginateDescribeLoadBalancers as paginateClassicLoadBalancers } from '@aws-sdk/client-elastic-load-balancing';
import {
  LoadBalancerTypeEnum,
  paginateDescribeLoadBalancers,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import { paginateListFunctions, paginateListFunctionUrlConfigs } from '@aws-sdk/client-lambda';
import { GetBucketWebsiteCommand, paginateListBuckets, type S3Client } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { readEach } from '../../shared/read-each.js';
import type { CloudFrontContext } from '../cloudfront-context.js';

/** The kinds of resources that answer CloudFront in the emulator. */
const ORIGIN_OPTION_KINDS = ['s3', 'load-balancer', 'api-gateway', 'lambda-function-url'] as const;

export type OriginOptionKind = (typeof ORIGIN_OPTION_KINDS)[number];
export const originOptionKindSchema = z.object({ kind: z.enum(ORIGIN_OPTION_KINDS) });

export interface OriginOption {
  /** The name of the bucket, load balancer, API or function. */
  name: string;
  domainName: string;
  /** For a bucket that serves a website: the name that answers as one. */
  websiteDomainName: string | null;
}

const REGION = 'us-east-1';
const NO_WEBSITE_ERROR = 'NoSuchWebsiteConfiguration';
const HTTP_PROTOCOL = 'HTTP';

function toOption(name: string | undefined, domainName: string | undefined): OriginOption[] {
  return domainName ? [{ name: name || domainName, domainName, websiteDomainName: null }] : [];
}

async function hasWebsite(client: S3Client, bucketName: string): Promise<boolean> {
  try {
    await client.send(new GetBucketWebsiteCommand({ Bucket: bucketName }));
    return true;
  } catch (error) {
    if ((error as { name?: string }).name === NO_WEBSITE_ERROR) return false;
    throw error;
  }
}

/** The last part of the emulator's address of a function URL, which AWS has in the host name. */
function functionUrlDomain(functionUrl: string | undefined): string | undefined {
  if (!functionUrl) return undefined;
  const { hostname, pathname } = new URL(functionUrl);
  if (hostname.endsWith('.on.aws')) return hostname;
  const urlId = pathname.split('/').findLast((segment) => segment !== '');
  return urlId && `${urlId}.lambda-url.${REGION}.on.aws`;
}

export function createOriginOptionsService(context: CloudFrontContext) {
  async function listBuckets(): Promise<OriginOption[]> {
    const client = context.s3();
    const names: string[] = [];
    for await (const page of paginateListBuckets({ client }, {})) {
      names.push(...(page.Buckets ?? []).flatMap((bucket) => bucket.Name ?? []));
    }
    return readEach(names, async (name) => ({
      name,
      domainName: `${name}.s3.${REGION}.amazonaws.com`,
      websiteDomainName: (await hasWebsite(client, name))
        ? `${name}.s3-website-${REGION}.amazonaws.com`
        : null,
    }));
  }

  /** Gateway load balancers have no address that a client could ask. */
  async function listLoadBalancers(): Promise<OriginOption[]> {
    const options: OriginOption[] = [];
    for await (const page of paginateDescribeLoadBalancers(
      { client: context.loadBalancing() },
      {},
    )) {
      const reachable = (page.LoadBalancers ?? []).filter(
        (balancer) => balancer.Type !== LoadBalancerTypeEnum.GATEWAY,
      );
      options.push(
        ...reachable.flatMap((balancer) => toOption(balancer.LoadBalancerName, balancer.DNSName)),
      );
    }
    for await (const page of paginateClassicLoadBalancers(
      { client: context.classicLoadBalancing() },
      {},
    )) {
      options.push(
        ...(page.LoadBalancerDescriptions ?? []).flatMap((balancer) =>
          toOption(balancer.LoadBalancerName, balancer.DNSName),
        ),
      );
    }
    return options;
  }

  /** WebSocket APIs are left out, because the emulator's CloudFront serves only HTTP requests. */
  async function listApis(): Promise<OriginOption[]> {
    const domainOf = (apiId: string | undefined) =>
      apiId && `${apiId}.execute-api.${REGION}.amazonaws.com`;
    const options: OriginOption[] = [];
    let nextToken: string | undefined;
    do {
      const page = await context.httpApis().send(new GetApisCommand({ NextToken: nextToken }));
      const httpApis = (page.Items ?? []).filter((api) => api.ProtocolType === HTTP_PROTOCOL);
      options.push(...httpApis.flatMap((api) => toOption(api.Name, domainOf(api.ApiId))));
      nextToken = page.NextToken;
    } while (nextToken);
    for await (const page of paginateGetRestApis({ client: context.restApis() }, {})) {
      options.push(...(page.items ?? []).flatMap((api) => toOption(api.name, domainOf(api.id))));
    }
    return options;
  }

  async function listFunctionUrls(): Promise<OriginOption[]> {
    const client = context.lambda();
    const names: string[] = [];
    for await (const page of paginateListFunctions({ client }, {})) {
      names.push(...(page.Functions ?? []).flatMap((item) => item.FunctionName ?? []));
    }
    const options = await readEach(names, async (name) => {
      const urls: OriginOption[] = [];
      for await (const page of paginateListFunctionUrlConfigs({ client }, { FunctionName: name })) {
        urls.push(
          ...(page.FunctionUrlConfigs ?? []).flatMap((config) =>
            toOption(name, functionUrlDomain(config.FunctionUrl)),
          ),
        );
      }
      return urls;
    });
    return options.flat();
  }

  async function listOriginOptions(kind: OriginOptionKind): Promise<OriginOption[]> {
    switch (kind) {
      case 's3':
        return listBuckets();
      case 'load-balancer':
        return listLoadBalancers();
      case 'api-gateway':
        return listApis();
      case 'lambda-function-url':
        return listFunctionUrls();
    }
  }

  return { listOriginOptions };
}

export type OriginOptionsService = ReturnType<typeof createOriginOptionsService>;
