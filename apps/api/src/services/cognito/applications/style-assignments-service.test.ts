import {
  AssociateManagedLoginBrandingCommand,
  CognitoIdentityProviderClient,
  ListManagedLoginBrandingAssociationsCommand,
  ListManagedLoginBrandingsCommand,
  ListUserPoolClientsCommand,
  ResourceNotFoundException,
} from '@aws-sdk/client-cognito-identity-provider';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { assignAppClients, listStyles } from './style-assignments-service.js';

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

describe('assignAppClients', () => {
  it('should assign each app client', async () => {
    cognitoMock.on(AssociateManagedLoginBrandingCommand).resolves({});

    await assignAppClients(client, POOL_ID, 'style-1', ['web', 'spa']);

    expect(
      cognitoMock
        .commandCalls(AssociateManagedLoginBrandingCommand)
        .map((call) => call.args[0].input),
    ).toEqual([
      { UserPoolId: POOL_ID, ManagedLoginBrandingId: 'style-1', ClientId: 'web' },
      { UserPoolId: POOL_ID, ManagedLoginBrandingId: 'style-1', ClientId: 'spa' },
    ]);
  });
});
