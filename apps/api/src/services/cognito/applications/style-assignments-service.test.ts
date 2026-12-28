import {
  AssociateManagedLoginBrandingCommand,
  CognitoIdentityProviderClient,
  DisassociateManagedLoginBrandingCommand,
  ListManagedLoginBrandingAssociationsCommand,
  ListManagedLoginBrandingsCommand,
  ListUserPoolClientsCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { assignAppClients, listStyles, unassignAppClients } from './style-assignments-service.js';

const POOL_ID = 'us-east-1_abc123';
const CREATED = new Date('2026-11-20T10:00:00.000Z');

function associationOf(clientId: string) {
  return {
    UserPoolId: POOL_ID,
    ManagedLoginBrandingId: 'style-1',
    ClientId: clientId,
    CreationDate: CREATED,
  };
}

const cognitoMock = mockClient(CognitoIdentityProviderClient);
const client = new CognitoIdentityProviderClient({ region: 'us-east-1' });

beforeEach(() => {
  cognitoMock.reset();
  cognitoMock
    .on(ListUserPoolClientsCommand)
    .resolves({ UserPoolClients: [{ ClientId: 'web', ClientName: 'my web app' }] });
});

describe('listStyles', () => {
  it('should list the styles of every page with their app clients', async () => {
    cognitoMock
      .on(ListManagedLoginBrandingsCommand)
      .resolvesOnce({
        ManagedLoginBrandings: [
          {
            ManagedLoginBrandingId: 'style-1',
            ManagedLoginBrandingName: 'Blue',
            UseCognitoProvidedValues: true,
            CreationDate: CREATED,
            LastModifiedDate: CREATED,
          },
        ],
        NextToken: 'more',
      })
      .resolves({ ManagedLoginBrandings: [{ ManagedLoginBrandingId: 'style-2' }] });
    cognitoMock
      .on(ListManagedLoginBrandingAssociationsCommand)
      .resolves({})
      .on(ListManagedLoginBrandingAssociationsCommand, { ManagedLoginBrandingId: 'style-1' })
      .resolvesOnce({
        ManagedLoginBrandingAssociations: [associationOf('web')],
        NextToken: 'more',
      })
      .resolves({ ManagedLoginBrandingAssociations: [associationOf('gone')] });

    const styles = await listStyles(client, POOL_ID);

    expect(styles).toEqual([
      {
        managedLoginBrandingId: 'style-1',
        name: 'Blue',
        useCognitoProvidedValues: true,
        creationDate: CREATED.toISOString(),
        lastModifiedDate: CREATED.toISOString(),
        appClients: [
          { clientId: 'web', clientName: 'my web app', assignedDate: CREATED.toISOString() },
          { clientId: 'gone', clientName: null, assignedDate: CREATED.toISOString() },
        ],
      },
      expect.objectContaining({ managedLoginBrandingId: 'style-2', name: null, appClients: [] }),
    ]);
  });

  it('should skip a style that was deleted since it was listed', async () => {
    cognitoMock
      .on(ListManagedLoginBrandingsCommand)
      .resolves({ ManagedLoginBrandings: [{ ManagedLoginBrandingId: 'style-1' }] });
    cognitoMock.on(ListManagedLoginBrandingAssociationsCommand).rejects(
      new ResourceNotFoundException({
        message: 'ManagedLoginBranding does not exist.',
        $metadata: { httpStatusCode: 400 },
      }),
    );

    expect(await listStyles(client, POOL_ID)).toEqual([]);
  });

  it('should pass on other errors', async () => {
    cognitoMock
      .on(ListManagedLoginBrandingsCommand)
      .resolves({ ManagedLoginBrandings: [{ ManagedLoginBrandingId: 'style-1' }] });
    cognitoMock.on(ListManagedLoginBrandingAssociationsCommand).rejects(new Error('boom'));

    await expect(listStyles(client, POOL_ID)).rejects.toThrow('boom');
  });
});

/** The requests that changed an assignment, in order. */
function assignmentCalls() {
  return cognitoMock
    .calls()
    .map(({ args: [command] }) => command)
    .filter(
      (command) =>
        command instanceof AssociateManagedLoginBrandingCommand ||
        command instanceof DisassociateManagedLoginBrandingCommand,
    )
    .map((command) => {
      const { ManagedLoginBrandingId, ClientId } = command.input;
      const action = command instanceof AssociateManagedLoginBrandingCommand ? 'assign' : 'remove';
      return `${action} ${ClientId} ${ManagedLoginBrandingId}`;
    });
}

function mockAssignments(assignments: Record<string, string[]>) {
  cognitoMock.on(ListManagedLoginBrandingsCommand).resolves({
    ManagedLoginBrandings: Object.keys(assignments).map((id) => ({ ManagedLoginBrandingId: id })),
  });
  for (const [styleId, clientIds] of Object.entries(assignments)) {
    cognitoMock
      .on(ListManagedLoginBrandingAssociationsCommand, { ManagedLoginBrandingId: styleId })
      .resolves({ ManagedLoginBrandingAssociations: clientIds.map(associationOf) });
  }
  cognitoMock.on(AssociateManagedLoginBrandingCommand).resolves({});
  cognitoMock.on(DisassociateManagedLoginBrandingCommand).resolves({});
}

describe('assignAppClients', () => {
  it('should assign each app client that has another style or none', async () => {
    mockAssignments({ 'style-1': ['mobile'], 'style-2': ['web'] });

    await assignAppClients(client, POOL_ID, 'style-1', ['web', 'mobile', 'spa']);

    expect(assignmentCalls()).toEqual(['assign web style-1', 'assign spa style-1']);
  });

  it('should give app clients their former style back when a later one is refused', async () => {
    // Arrange
    mockAssignments({ 'style-1': [], 'style-2': ['web'] });
    cognitoMock
      .on(AssociateManagedLoginBrandingCommand, { ClientId: 'gone' })
      .rejects(new Error('No such client.'));

    // Act
    const assigned = assignAppClients(client, POOL_ID, 'style-1', ['web', 'spa', 'gone']);

    // Assert
    await expect(assigned).rejects.toThrow(/^No such client\.$/);
    expect(assignmentCalls()).toEqual([
      'assign web style-1',
      'assign spa style-1',
      'assign gone style-1',
      'remove spa style-1',
      'assign web style-2',
    ]);
  });

  it('should name the app clients that keep the style when the undo fails too', async () => {
    // Arrange
    mockAssignments({ 'style-1': [] });
    cognitoMock
      .on(AssociateManagedLoginBrandingCommand, { ClientId: 'gone' })
      .rejects(new Error('No such client.'));
    cognitoMock.on(DisassociateManagedLoginBrandingCommand).rejects(new Error('Throttled.'));

    // Act
    const assigned = assignAppClients(client, POOL_ID, 'style-1', ['spa', 'gone']);

    // Assert
    await expect(assigned).rejects.toThrow(/^No such client\. App client spa was assigned\. Check/);
  });
});

describe('unassignAppClients', () => {
  it('should remove only app clients that still have the style', async () => {
    mockAssignments({ 'style-1': ['web', 'spa'] });

    await unassignAppClients(client, POOL_ID, 'style-1', ['web', 'moved']);

    expect(assignmentCalls()).toEqual(['remove web style-1']);
  });

  it('should assign removed app clients again when a later one is refused', async () => {
    // Arrange
    mockAssignments({ 'style-1': ['web', 'spa'] });
    cognitoMock
      .on(DisassociateManagedLoginBrandingCommand, { ClientId: 'spa' })
      .rejects(new Error('Throttled.'));

    // Act
    const removed = unassignAppClients(client, POOL_ID, 'style-1', ['web', 'spa']);

    // Assert
    await expect(removed).rejects.toThrow(/^Throttled\.$/);
    expect(assignmentCalls()).toEqual([
      'remove web style-1',
      'remove spa style-1',
      'assign web style-1',
    ]);
  });
});
