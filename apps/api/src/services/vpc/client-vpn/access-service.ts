import {
  AuthorizeClientVpnIngressCommand,
  CreateClientVpnRouteCommand,
  DeleteClientVpnRouteCommand,
  type EC2Client,
  paginateDescribeClientVpnAuthorizationRules,
  paginateDescribeClientVpnRoutes,
  RevokeClientVpnIngressCommand,
} from '@aws-sdk/client-ec2';
import { collect } from '../vpc-pages.js';

export interface ClientVpnRouteSummary {
  destinationCidrBlock: string;
  /** A subnet ID, or "local". */
  targetSubnetId: string;
  type: string | null;
  /** "associate" for the route of a target network, "add-route" for a route added by hand. */
  origin: string | null;
  state: string | null;
  description: string;
}

export interface AuthorizationRuleSummary {
  destinationCidrBlock: string;
  /** null when the rule is for all users. */
  accessGroupId: string | null;
  state: string | null;
  description: string;
}

type RouteKey = Pick<ClientVpnRouteSummary, 'destinationCidrBlock' | 'targetSubnetId'>;
type RuleKey = Pick<AuthorizationRuleSummary, 'destinationCidrBlock' | 'accessGroupId'>;

export async function listClientVpnRoutes(
  client: EC2Client,
  endpointId: string,
): Promise<ClientVpnRouteSummary[]> {
  const routes = await collect(
    paginateDescribeClientVpnRoutes({ client }, { ClientVpnEndpointId: endpointId }),
    (page) => page.Routes,
  );
  return routes.map((route) => ({
    destinationCidrBlock: route.DestinationCidr ?? '',
    targetSubnetId: route.TargetSubnet ?? '',
    type: route.Type ?? null,
    origin: route.Origin ?? null,
    state: route.Status?.Code ?? null,
    description: route.Description ?? '',
  }));
}

export async function createClientVpnRoute(
  client: EC2Client,
  endpointId: string,
  route: RouteKey & { description: string },
): Promise<void> {
  await client.send(
    new CreateClientVpnRouteCommand({
      ClientVpnEndpointId: endpointId,
      DestinationCidrBlock: route.destinationCidrBlock,
      TargetVpcSubnetId: route.targetSubnetId,
      Description: route.description || undefined,
    }),
  );
}

export async function deleteClientVpnRoute(
  client: EC2Client,
  endpointId: string,
  route: RouteKey,
): Promise<void> {
  await client.send(
    new DeleteClientVpnRouteCommand({
      ClientVpnEndpointId: endpointId,
      DestinationCidrBlock: route.destinationCidrBlock,
      TargetVpcSubnetId: route.targetSubnetId,
    }),
  );
}

export async function listAuthorizationRules(
  client: EC2Client,
  endpointId: string,
): Promise<AuthorizationRuleSummary[]> {
  const rules = await collect(
    paginateDescribeClientVpnAuthorizationRules({ client }, { ClientVpnEndpointId: endpointId }),
    (page) => page.AuthorizationRules,
  );
  return rules.map((rule) => ({
    destinationCidrBlock: rule.DestinationCidr ?? '',
    accessGroupId: rule.AccessAll ? null : (rule.GroupId ?? null),
    state: rule.Status?.Code ?? null,
    description: rule.Description ?? '',
  }));
}

export async function addAuthorizationRule(
  client: EC2Client,
  endpointId: string,
  rule: RuleKey & { description: string },
): Promise<void> {
  await client.send(
    new AuthorizeClientVpnIngressCommand({
      ClientVpnEndpointId: endpointId,
      TargetNetworkCidr: rule.destinationCidrBlock,
      ...(rule.accessGroupId === null
        ? { AuthorizeAllGroups: true }
        : { AccessGroupId: rule.accessGroupId }),
      Description: rule.description || undefined,
    }),
  );
}

export async function removeAuthorizationRule(
  client: EC2Client,
  endpointId: string,
  rule: RuleKey,
): Promise<void> {
  await client.send(
    new RevokeClientVpnIngressCommand({
      ClientVpnEndpointId: endpointId,
      TargetNetworkCidr: rule.destinationCidrBlock,
      ...(rule.accessGroupId === null
        ? { RevokeAllGroups: true }
        : { AccessGroupId: rule.accessGroupId }),
    }),
  );
}
