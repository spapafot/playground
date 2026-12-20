import {
  CreateGrantCommand,
  DescribeKeyCommand,
  KMSClient,
  ListGrantsCommand,
  RetireGrantCommand,
  RevokeGrantCommand,
} from '@aws-sdk/client-kms';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createGrantsService } from './grants-service.js';
import { createGrantsRoutes } from './routes.js';

const kmsMock = mockClient(KMSClient);
const service = createGrantsService({ getClient: () => new KMSClient({ region: 'us-east-1' }) });
const routes = createGrantsRoutes(service);

const KEY_ID = '1234abcd-12ab-34cd-56ef-1234567890ab';
const KEY_ARN = `arn:aws:kms:us-east-1:000000000000:key/${KEY_ID}`;
const GRANT_ID = 'a'.repeat(64);
const ROLE_ARN = 'arn:aws:iam::000000000000:role/app';

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

beforeEach(() => {
  kmsMock.reset();
});

describe('KMS grants', () => {
  it('should list grants with their constraints', async () => {
    // Arrange
    kmsMock.on(ListGrantsCommand).resolves({
      Grants: [
        {
          GrantId: GRANT_ID,
          Name: 'app',
          GranteePrincipal: ROLE_ARN,
          Operations: ['Decrypt'],
          Constraints: { EncryptionContextSubset: { team: 'a' } },
          CreationDate: new Date('2026-12-18T10:00:00.000Z'),
        },
      ],
    });

    // Act
    const response = await routes.request(`/keys/${KEY_ID}/grants`);

    // Assert
    expect(await response.json()).toEqual({
      grants: [
        {
          grantId: GRANT_ID,
          name: 'app',
          granteePrincipal: ROLE_ARN,
          retiringPrincipal: null,
          operations: ['Decrypt'],
          encryptionContextEquals: {},
          encryptionContextSubset: { team: 'a' },
          creationDate: '2026-12-18T10:00:00.000Z',
        },
      ],
    });
  });

  it('should create a grant and leave out empty constraints and names', async () => {
    // Arrange
    kmsMock.on(CreateGrantCommand).resolves({ GrantId: GRANT_ID, GrantToken: 'token' });

    // Act
    const response = await routes.request(
      `/keys/${KEY_ID}/grants`,
      json('POST', {
        granteePrincipal: ROLE_ARN,
        operations: ['Encrypt', 'Decrypt'],
        name: '',
        encryptionContextEquals: {},
      }),
    );

    // Assert
    expect(response.status).toBe(400);

    // Arrange: the same without the empty name
    const created = await routes.request(
      `/keys/${KEY_ID}/grants`,
      json('POST', {
        granteePrincipal: ROLE_ARN,
        operations: ['Encrypt', 'Decrypt'],
        encryptionContextEquals: {},
      }),
    );

    // Assert
    expect(created.status).toBe(201);
    expect(await created.json()).toEqual({ grant: { grantId: GRANT_ID, grantToken: 'token' } });
    expect(kmsMock.commandCalls(CreateGrantCommand)[0]?.args[0].input).toEqual({
      KeyId: KEY_ID,
      GranteePrincipal: ROLE_ARN,
      Operations: ['Encrypt', 'Decrypt'],
    });
  });

  it('should send both encryption context constraints', async () => {
    // Arrange
    kmsMock.on(CreateGrantCommand).resolves({ GrantId: GRANT_ID });

    // Act
    await service.createGrant(KEY_ID, {
      granteePrincipal: ROLE_ARN,
      retiringPrincipal: ROLE_ARN,
      operations: ['Decrypt'],
      name: 'app',
      encryptionContextEquals: { a: '1' },
      encryptionContextSubset: { b: '2' },
    });

    // Assert
    expect(kmsMock.commandCalls(CreateGrantCommand)[0]?.args[0].input).toMatchObject({
      RetiringPrincipal: ROLE_ARN,
      Name: 'app',
      Constraints: { EncryptionContextEquals: { a: '1' }, EncryptionContextSubset: { b: '2' } },
    });
  });

  it.each<[Record<string, unknown>, string]>([
    [{ granteePrincipal: 'logs.us-east-1.amazonaws.com', operations: ['Decrypt'] }, 'a service'],
    [{ granteePrincipal: ROLE_ARN, operations: [] }, 'no operation'],
    [{ granteePrincipal: ROLE_ARN, operations: ['Fly'] }, 'an unknown operation'],
    [{ granteePrincipal: ROLE_ARN, operations: ['Decrypt'], name: 'my grant' }, 'a space'],
  ])('should refuse %j (%s)', async (body) => {
    // Act
    const response = await routes.request(`/keys/${KEY_ID}/grants`, json('POST', body));

    // Assert
    expect(response.status).toBe(400);
    expect(kmsMock.commandCalls(CreateGrantCommand)).toHaveLength(0);
  });

  it('should retire a grant with the key ARN, which RetireGrant needs', async () => {
    // Arrange
    kmsMock.on(DescribeKeyCommand).resolves({ KeyMetadata: { KeyId: KEY_ID, Arn: KEY_ARN } });
    kmsMock.on(RetireGrantCommand).resolves({});

    // Act
    const response = await routes.request(`/keys/${KEY_ID}/grants/${GRANT_ID}/retire`, {
      method: 'POST',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(kmsMock.commandCalls(RetireGrantCommand)[0]?.args[0].input).toEqual({
      KeyId: KEY_ARN,
      GrantId: GRANT_ID,
    });
  });

  it('should revoke a grant', async () => {
    // Arrange
    kmsMock.on(RevokeGrantCommand).resolves({});

    // Act
    const response = await routes.request(`/keys/${KEY_ID}/grants/${GRANT_ID}`, {
      method: 'DELETE',
    });

    // Assert
    expect(response.status).toBe(204);
    expect(kmsMock.commandCalls(RevokeGrantCommand)[0]?.args[0].input).toEqual({
      KeyId: KEY_ID,
      GrantId: GRANT_ID,
    });
  });
});
