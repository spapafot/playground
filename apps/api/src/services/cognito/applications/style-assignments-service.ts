import {
  AssociateManagedLoginBrandingCommand,
  type CognitoIdentityProviderClient,
  DisassociateManagedLoginBrandingCommand,
  ListManagedLoginBrandingAssociationsCommand,
  ListManagedLoginBrandingsCommand,
  type ManagedLoginBrandingAssociationType,
  type ManagedLoginBrandingsDescriptionType,
  ResourceNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { withReportedRollback } from '../../shared/reported-rollback.js';
import { listAppClients } from './app-clients-service.js';

export interface AssignedAppClient {
  clientId: string;
  /** Null when the app client no longer exists. */
  clientName: string | null;
  assignedDate: string | null;
}

export interface StyleSummary {
  managedLoginBrandingId: string;
  name: string | null;
  /** True while nothing of the style was changed from what Cognito provides. */
  useCognitoProvidedValues: boolean;
  creationDate: string | null;
  lastModifiedDate: string | null;
}

export interface ManagedLoginStyle extends StyleSummary {
  appClients: AssignedAppClient[];
}

/** The most that Cognito answers on one page. */
const PAGE_SIZE = 60;

function isoDate(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function toStyleSummary(style: ManagedLoginBrandingsDescriptionType): StyleSummary {
  return {
    managedLoginBrandingId: style.ManagedLoginBrandingId ?? '',
    name: style.ManagedLoginBrandingName ?? null,
    useCognitoProvidedValues: style.UseCognitoProvidedValues ?? false,
    creationDate: isoDate(style.CreationDate),
    lastModifiedDate: isoDate(style.LastModifiedDate),
  };
}

async function listAssociations(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
): Promise<ManagedLoginBrandingAssociationType[]> {
  const associations: ManagedLoginBrandingAssociationType[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new ListManagedLoginBrandingAssociationsCommand({
        UserPoolId: userPoolId,
        ManagedLoginBrandingId: styleId,
        MaxResults: PAGE_SIZE,
        NextToken: nextToken,
      }),
    );
    associations.push(...(page.ManagedLoginBrandingAssociations ?? []));
    nextToken = page.NextToken;
  } while (nextToken);
  return associations;
}

async function listStyleSummaries(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<StyleSummary[]> {
  const summaries: StyleSummary[] = [];
  let nextToken: string | undefined;
  do {
    const page = await client.send(
      new ListManagedLoginBrandingsCommand({
        UserPoolId: userPoolId,
        MaxResults: PAGE_SIZE,
        NextToken: nextToken,
      }),
    );
    summaries.push(...(page.ManagedLoginBrandings ?? []).map(toStyleSummary));
    nextToken = page.NextToken;
  } while (nextToken);
  return summaries;
}

async function readClientNames(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<Map<string, string>> {
  const appClients = await listAppClients(client, userPoolId);
  return new Map(appClients.map(({ clientId, clientName }) => [clientId, clientName]));
}

function toAssignedAppClient(
  { ClientId = '', CreationDate }: ManagedLoginBrandingAssociationType,
  clientNames: Map<string, string>,
): AssignedAppClient {
  return {
    clientId: ClientId,
    clientName: clientNames.get(ClientId) ?? null,
    assignedDate: isoDate(CreationDate),
  };
}

/** The app clients that show the style on their login pages. */
export async function listAssignedAppClients(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
): Promise<AssignedAppClient[]> {
  const [associations, clientNames] = await Promise.all([
    listAssociations(client, userPoolId, styleId),
    readClientNames(client, userPoolId),
  ]);
  return associations.map((association) => toAssignedAppClient(association, clientNames));
}

export async function listStyles(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
): Promise<ManagedLoginStyle[]> {
  const summaries = await listStyleSummaries(client, userPoolId);
  if (summaries.length === 0) return [];

  const clientNames = await readClientNames(client, userPoolId);
  const styles = await Promise.all(
    summaries.map(async (summary) => {
      try {
        const associations = await listAssociations(
          client,
          userPoolId,
          summary.managedLoginBrandingId,
        );
        return {
          ...summary,
          appClients: associations.map((entry) => toAssignedAppClient(entry, clientNames)),
        };
      } catch (error) {
        // Deleted since it was listed
        if (error instanceof ResourceNotFoundException) return null;
        throw error;
      }
    }),
  );
  return styles.filter((style): style is ManagedLoginStyle => style !== null);
}

const PARTIAL_CHANGE_TEXT = 'Check the app clients of the style before you try again.';

async function associate(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  clientId: string,
): Promise<void> {
  await client.send(
    new AssociateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      ClientId: clientId,
    }),
  );
}

async function disassociate(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  clientId: string,
): Promise<void> {
  await client.send(
    new DisassociateManagedLoginBrandingCommand({
      UserPoolId: userPoolId,
      ManagedLoginBrandingId: styleId,
      ClientId: clientId,
    }),
  );
}

/**
 * An app client has one style: a client of another style moves to this one. When one of them is
 * refused, those before it go back to the style that they had.
 */
export async function assignAppClients(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  clientIds: readonly string[],
): Promise<void> {
  const styles = await listStyles(client, userPoolId);
  const formerStyles = new Map(
    styles.flatMap(({ managedLoginBrandingId, appClients }) =>
      appClients.map(({ clientId }) => [clientId, managedLoginBrandingId] as const),
    ),
  );
  await withReportedRollback(PARTIAL_CHANGE_TEXT, async (onFailure) => {
    for (const clientId of clientIds) {
      const formerStyleId = formerStyles.get(clientId);
      if (formerStyleId === styleId) continue;
      await associate(client, userPoolId, styleId, clientId);
      onFailure(
        () =>
          formerStyleId
            ? associate(client, userPoolId, formerStyleId, clientId)
            : disassociate(client, userPoolId, styleId, clientId),
        `App client ${clientId} was assigned.`,
      );
    }
  });
}

/** Leaves out app clients that have another style by now, so that an undo can't move them. */
export async function unassignAppClients(
  client: CognitoIdentityProviderClient,
  userPoolId: string,
  styleId: string,
  clientIds: readonly string[],
): Promise<void> {
  const associations = await listAssociations(client, userPoolId, styleId);
  const assignedIds = new Set(associations.map(({ ClientId }) => ClientId));
  await withReportedRollback(PARTIAL_CHANGE_TEXT, async (onFailure) => {
    for (const clientId of clientIds.filter((id) => assignedIds.has(id))) {
      await disassociate(client, userPoolId, styleId, clientId);
      onFailure(
        () => associate(client, userPoolId, styleId, clientId),
        `App client ${clientId} was removed.`,
      );
    }
  });
}
