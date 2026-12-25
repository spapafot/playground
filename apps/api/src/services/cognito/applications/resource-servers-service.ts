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

/** A member that is left out stays as it is. */
export interface ResourceServerChanges {
  name?: string;
  scopes?: ResourceServerScope[];
  /** The scopes that the form was opened with; without them, `scopes` replace all. */
  loadedScopes?: ResourceServerScope[];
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

/** The current scopes with only those changed that the user added, edited or removed. */
export function applyScopeEdit(
  current: ResourceServerScope[],
  loaded: ResourceServerScope[],
  desired: ResourceServerScope[],
): ResourceServerScope[] {
  const loadedDescriptions = new Map(
    loaded.map(({ scopeName, scopeDescription }) => [scopeName, scopeDescription]),
  );
  const desiredNames = new Set(desired.map(({ scopeName }) => scopeName));
  const edited = new Map(
    desired
      .filter(({ scopeName, scopeDescription }) => {
        return loadedDescriptions.get(scopeName) !== scopeDescription;
      })
      .map((scope) => [scope.scopeName, scope]),
  );
  const kept = current
    .filter(({ scopeName }) => desiredNames.has(scopeName) || !loadedDescriptions.has(scopeName))
    .map((scope) => edited.get(scope.scopeName) ?? scope);
  const keptNames = new Set(kept.map(({ scopeName }) => scopeName));
  return [...kept, ...[...edited.values()].filter(({ scopeName }) => !keptNames.has(scopeName))];
}

/** UpdateResourceServer replaces the name and the whole scope list, so both always go out. */
export async function updateResourceServer(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  identifier: string,
  changes: ResourceServerChanges,
): Promise<ResourceServer> {
  const current = await getResourceServer(client, userPoolId, identifier);
  const { name = current.name, scopes = current.scopes, loadedScopes = current.scopes } = changes;
  const { ResourceServer } = await client.send(
    new UpdateResourceServerCommand({
      UserPoolId: userPoolId,
      Identifier: identifier,
      Name: name,
      Scopes: toSdkScopes(
        changes.scopes ? applyScopeEdit(current.scopes, loadedScopes, scopes) : current.scopes,
      ),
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
