import { type App, ListAppsCommand } from '@aws-sdk/client-amplify';
import { GetRestApisCommand, GetStagesCommand, type RestApi } from '@aws-sdk/client-api-gateway';
import {
  DescribeUserPoolCommand,
  ListUserPoolsCommand,
  type UserPoolDescriptionType,
} from '@aws-sdk/client-cognito-identity-provider';
import {
  DescribeLoadBalancersCommand,
  type LoadBalancer,
} from '@aws-sdk/client-elastic-load-balancing-v2';
import type { ResourceType, Scope } from '@aws-sdk/client-wafv2';
import { listTaggedDistributions } from '../../cloudfront/distributions/distribution-store.js';
import { NAME_TAG } from '../../cloudfront/distributions/distribution-tags.js';
import { readEach } from '../../shared/read-each.js';
import type { WafContext } from '../waf-context.js';

/** The types that WAF itself lists for a web ACL. The emulator checks the requests of all of them. */
export const LISTED_TYPES = {
  REGIONAL: ['APPLICATION_LOAD_BALANCER', 'API_GATEWAY', 'COGNITO_USER_POOL'],
  CLOUDFRONT: ['AMPLIFY'],
} as const satisfies Record<Scope, readonly ResourceType[]>;

/** WAF has no resource type for a distribution, only the name of its body size limit. */
export const DISTRIBUTION_TYPE = 'CLOUDFRONT';

export type ProtectableType = (typeof LISTED_TYPES)[Scope][number] | typeof DISTRIBUTION_TYPE;

export interface ProtectableResource {
  arn: string;
  name: string;
  type: ProtectableType;
}

export interface ListedResource extends ProtectableResource {
  /** What a distribution stores for its web ACL, null for none. The other lists don't name it. */
  webAclArn?: string | null;
}

const COGNITO_PAGE_SIZE = 60;
const AMPLIFY_PAGE_SIZE = 100;
const API_GATEWAY_PAGE_SIZE = 500;

/** Reads the pages of an API that answers with the token of the next one. */
async function readPages<Item>(
  readPage: (token: string | undefined) => Promise<{ items?: Item[]; next?: string }>,
): Promise<Item[]> {
  const all: Item[] = [];
  let token: string | undefined;
  do {
    const { items = [], next } = await readPage(token);
    all.push(...items);
    token = next;
  } while (token);
  return all;
}

async function listLoadBalancers({ elbv2 }: WafContext): Promise<ProtectableResource[]> {
  const loadBalancers = await readPages<LoadBalancer>(async (Marker) => {
    const page = await elbv2().send(new DescribeLoadBalancersCommand({ Marker }));
    return { items: page.LoadBalancers, next: page.NextMarker };
  });
  return loadBalancers
    .filter((loadBalancer) => loadBalancer.Type === 'application')
    .map((loadBalancer) => ({
      arn: loadBalancer.LoadBalancerArn ?? '',
      name: loadBalancer.LoadBalancerName ?? '',
      type: 'APPLICATION_LOAD_BALANCER',
    }));
}

async function listRestApiStages({
  apiGateway,
  region,
}: WafContext): Promise<ProtectableResource[]> {
  const apis = await readPages<RestApi>(async (position) => {
    const page = await apiGateway().send(
      new GetRestApisCommand({ position, limit: API_GATEWAY_PAGE_SIZE }),
    );
    return { items: page.items, next: page.position };
  });
  const stages = await readEach(apis, async (api) => {
    const { item: items = [] } = await apiGateway().send(
      new GetStagesCommand({ restApiId: api.id }),
    );
    return items.map((stage): ProtectableResource => ({
      arn: `arn:aws:apigateway:${region}::/restapis/${api.id}/stages/${stage.stageName}`,
      name: `${api.name} - ${stage.stageName}`,
      type: 'API_GATEWAY',
    }));
  });
  return stages.flat();
}

async function listUserPools({ cognito }: WafContext): Promise<ProtectableResource[]> {
  const pools = await readPages<UserPoolDescriptionType>(async (NextToken) => {
    const page = await cognito().send(
      new ListUserPoolsCommand({ MaxResults: COGNITO_PAGE_SIZE, NextToken }),
    );
    return { items: page.UserPools, next: page.NextToken };
  });
  return readEach(pools, async (pool): Promise<ProtectableResource> => {
    // The list has no ARNs
    const { UserPool: details } = await cognito().send(
      new DescribeUserPoolCommand({ UserPoolId: pool.Id }),
    );
    return { arn: details?.Arn ?? '', name: pool.Name ?? '', type: 'COGNITO_USER_POOL' };
  });
}

async function listAmplifyApps({ amplify }: WafContext): Promise<ProtectableResource[]> {
  const apps = await readPages<App>(async (nextToken) => {
    const page = await amplify().send(
      new ListAppsCommand({ maxResults: AMPLIFY_PAGE_SIZE, nextToken }),
    );
    return { items: page.apps, next: page.nextToken };
  });
  return apps.map((app) => ({ arn: app.appArn ?? '', name: app.name ?? '', type: 'AMPLIFY' }));
}

async function listDistributions({ cloudFront }: WafContext): Promise<ListedResource[]> {
  const distributions = await listTaggedDistributions(cloudFront());
  return distributions.map(({ summary: { ARN: arn = '', Id: id = '', WebACLId }, tags }) => ({
    arn,
    webAclArn: WebACLId || null,
    // Several distributions can have the same name
    name: tags[NAME_TAG] ? `${tags[NAME_TAG]} (${id})` : id,
    type: DISTRIBUTION_TYPE,
  }));
}

/** Everything that a web ACL of the scope can protect. */
export async function listProtectableResources(
  context: WafContext,
  scope: Scope,
): Promise<ListedResource[]> {
  const listers: ((context: WafContext) => Promise<ListedResource[]>)[] =
    scope === 'CLOUDFRONT'
      ? [listDistributions, listAmplifyApps]
      : [listLoadBalancers, listRestApiStages, listUserPools];
  return (await Promise.all(listers.map((list) => list(context)))).flat();
}
