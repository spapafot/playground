import {
  type CognitoIdentityClient,
  DeleteIdentitiesCommand,
  DescribeIdentityCommand,
  DescribeIdentityPoolCommand,
  type IdentityDescription,
  ListIdentitiesCommand,
  LookupDeveloperIdentityCommand,
} from '@aws-sdk/client-cognito-identity';

/** ListIdentities and DeleteIdentities take at most 60 identities. */
export const MAX_IDENTITIES_PER_CALL = 60;

export interface Identity {
  id: string;
  /** The providers its users signed in with. Empty for a guest. */
  logins: string[];
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface IdentityDetail extends Identity {
  /** The user IDs that the pool's custom developer provider linked to it. */
  developerUserIdentifiers: string[];
}

export interface IdentitiesPage {
  identities: Identity[];
  nextToken: string | null;
}

function toIdentity(identity: IdentityDescription): Identity {
  return {
    id: identity.IdentityId ?? '',
    logins: identity.Logins ?? [],
    creationDate: identity.CreationDate?.toISOString() ?? null,
    lastModifiedDate: identity.LastModifiedDate?.toISOString() ?? null,
  };
}

export async function listIdentities(
  client: CognitoIdentityClient,
  identityPoolId: string,
  nextToken?: string,
): Promise<IdentitiesPage> {
  const page = await client.send(
    new ListIdentitiesCommand({
      IdentityPoolId: identityPoolId,
      MaxResults: MAX_IDENTITIES_PER_CALL,
      NextToken: nextToken,
    }),
  );
  return {
    identities: (page.Identities ?? []).map(toIdentity),
    nextToken: page.NextToken ?? null,
  };
}

async function listDeveloperUserIdentifiers(
  client: CognitoIdentityClient,
  identityPoolId: string,
  identityId: string,
): Promise<string[]> {
  const identifiers: string[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new LookupDeveloperIdentityCommand({
        IdentityPoolId: identityPoolId,
        IdentityId: identityId,
        MaxResults: MAX_IDENTITIES_PER_CALL,
        NextToken: nextToken,
      }),
    );
    identifiers.push(...(page.DeveloperUserIdentifierList ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return identifiers;
}

export async function getIdentity(
  client: CognitoIdentityClient,
  identityPoolId: string,
  identityId: string,
): Promise<IdentityDetail> {
  const [identity, pool] = await Promise.all([
    client.send(new DescribeIdentityCommand({ IdentityId: identityId })),
    client.send(new DescribeIdentityPoolCommand({ IdentityPoolId: identityPoolId })),
  ]);
  const { DeveloperProviderName: developerProvider } = pool;
  const isDeveloperIdentity =
    developerProvider !== undefined && identity.Logins?.includes(developerProvider);
  return {
    ...toIdentity(identity),
    developerUserIdentifiers: isDeveloperIdentity
      ? await listDeveloperUserIdentifiers(client, identityPoolId, identityId)
      : [],
  };
}

/** Answers the IDs of the identities that could not be deleted. */
export async function deleteIdentities(
  client: CognitoIdentityClient,
  identityIds: readonly string[],
): Promise<string[]> {
  const { UnprocessedIdentityIds = [] } = await client.send(
    new DeleteIdentitiesCommand({ IdentityIdsToDelete: [...identityIds] }),
  );
  return UnprocessedIdentityIds.map((identity) => identity.IdentityId ?? '');
}
