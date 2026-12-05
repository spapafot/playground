import {
  type CognitoIdentityProviderClient,
  CreateResourceServerCommand,
  DeleteResourceServerCommand,
  DescribeResourceServerCommand,
  paginateListResourceServers,
  type ResourceServerType,
  UpdateResourceServerCommand,
} from '@aws-sdk/client-cognito-identity-provider';

/** ListResourceServers takes at most 50 per page. */
const LIST_PAGE_SIZE = 50;

export interface ResourceServerScope {
  scopeName: string;
  scopeDescription: string;
}

export interface ResourceServer {
  /** Often a URL such as https://api.example.com; scopes are "<identifier>/<scope name>". */
  identifier: string;
  name: string;
  scopes: ResourceServerScope[];
}

export interface ResourceServerInput {
  name: string;
  scopes: ResourceServerScope[];
}

export function toResourceServer(server: ResourceServerType): ResourceServer {
  return {
    identifier: server.Identifier ?? '',
    name: server.Name ?? '',
    scopes: (server.Scopes ?? []).map((scope) => ({
      scopeName: scope.ScopeName ?? '',
      scopeDescription: scope.ScopeDescription ?? '',
    })),
  };
}

function toSdkScopes(scopes: ResourceServerScope[]) {
  return scopes.map((scope) => ({
    ScopeName: scope.scopeName,
    ScopeDescription: scope.scopeDescription,
  }));
}

function requireServer(server: ResourceServerType | undefined, operation: string): ResourceServer {
  if (!server) throw new Error(`${operation} returned no resource server.`);
  return toResourceServer(server);
}

export async function listResourceServers(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<ResourceServer[]> {
  const servers: ResourceServer[] = [];
  const pages = paginateListResourceServers(
    { client, pageSize: LIST_PAGE_SIZE },
    { UserPoolId: userPoolId, MaxResults: LIST_PAGE_SIZE },
  );
  for await (const page of pages) {
    servers.push(...(page.ResourceServers ?? []).map(toResourceServer));
  }
  return servers;
}

export async function getResourceServer(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  identifier: string,
): Promise<ResourceServer> {
  const { ResourceServer } = await client.send(
    new DescribeResourceServerCommand({ UserPoolId: userPoolId, Identifier: identifier }),
  );
  return requireServer(ResourceServer, 'DescribeResourceServer');
}

export async function createResourceServer(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  input: ResourceServerInput & { identifier: string },
): Promise<ResourceServer> {
  const { ResourceServer } = await client.send(
    new CreateResourceServerCommand({
      UserPoolId: userPoolId,
      Identifier: input.identifier,
      Name: input.name,
      Scopes: toSdkScopes(input.scopes),
    }),
  );
  return requireServer(ResourceServer, 'CreateResourceServer');
}

/** UpdateResourceServer replaces the name and the whole scope list. */
export async function updateResourceServer(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  identifier: string,
  input: ResourceServerInput,
): Promise<ResourceServer> {
  const { ResourceServer } = await client.send(
    new UpdateResourceServerCommand({
      UserPoolId: userPoolId,
      Identifier: identifier,
      Name: input.name,
      Scopes: toSdkScopes(input.scopes),
    }),
  );
  return requireServer(ResourceServer, 'UpdateResourceServer');
}

export async function deleteResourceServer(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  identifier: string,
): Promise<void> {
  await client.send(
    new DeleteResourceServerCommand({ UserPoolId: userPoolId, Identifier: identifier }),
  );
}
