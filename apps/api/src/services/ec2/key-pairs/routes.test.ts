import {
  CreateKeyPairCommand,
  DeleteKeyPairCommand,
  DescribeKeyPairsCommand,
  EC2Client,
  ImportKeyPairCommand,
} from '@aws-sdk/client-ec2';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { callRoutes, createTestContext } from '../ec2-test-context.js';
import { createKeyPairsRoutes } from './routes.js';

const KEY_PAIR_ID = 'key-0000000000000000a';
const PRIVATE_KEY = '-----BEGIN RSA PRIVATE KEY-----\nMIIE...\n-----END RSA PRIVATE KEY-----';

const ec2Mock = mockClient(EC2Client);
const routes = createKeyPairsRoutes(createTestContext());

beforeEach(() => {
  ec2Mock.reset();
});

describe('EC2 key pairs routes', () => {
  describe('GET /', () => {
    it('should list the key pairs with their type, fingerprint and tags', async () => {
      // Arrange
      ec2Mock.on(DescribeKeyPairsCommand).resolves({
        KeyPairs: [
          {
            KeyPairId: KEY_PAIR_ID,
            KeyName: 'deploy',
            KeyType: 'ed25519',
            KeyFingerprint: 'SHA256:abc',
            CreateTime: new Date('2026-11-15T10:00:00Z'),
            Tags: [{ Key: 'team', Value: 'ops' }],
          },
        ],
      });

      // Act
      const response = await callRoutes(routes, '/');

      // Assert
      expect(response).toEqual({
        status: 200,
        body: {
          keyPairs: [
            {
              keyPairId: KEY_PAIR_ID,
              keyName: 'deploy',
              keyType: 'ed25519',
              keyFingerprint: 'SHA256:abc',
              createTime: '2026-11-15T10:00:00.000Z',
              tags: [{ key: 'team', value: 'ops' }],
            },
          ],
        },
      });
    });
  });

  describe('POST /', () => {
    it('should create the key pair with its tags and return the private key', async () => {
      // Arrange
      ec2Mock.on(CreateKeyPairCommand).resolves({
        KeyPairId: KEY_PAIR_ID,
        KeyName: 'deploy',
        KeyFingerprint: 'ab:cd',
        KeyMaterial: PRIVATE_KEY,
      });

      // Act
      const response = await callRoutes(routes, '/', 'POST', {
        keyName: 'deploy',
        keyType: 'rsa',
        keyFormat: 'ppk',
        tags: [{ key: 'team', value: 'ops' }],
      });

      // Assert
      expect(response).toEqual({
        status: 201,
        body: {
          keyPair: {
            keyPairId: KEY_PAIR_ID,
            keyName: 'deploy',
            keyFingerprint: 'ab:cd',
            keyMaterial: PRIVATE_KEY,
          },
        },
      });
      expect(ec2Mock.commandCalls(CreateKeyPairCommand)[0]?.args[0].input).toEqual({
        KeyName: 'deploy',
        KeyType: 'rsa',
        KeyFormat: 'ppk',
        TagSpecifications: [{ ResourceType: 'key-pair', Tags: [{ Key: 'team', Value: 'ops' }] }],
      });
    });

    it.each([
      ['a leading space', ' deploy'],
      ['a non-ASCII character', 'déploy'],
      ['an empty name', ''],
    ])('should refuse %s before calling the emulator', async (_case, keyName) => {
      // Act
      const response = await callRoutes(routes, '/', 'POST', { keyName });

      // Assert
      expect(response.status).toBe(400);
      expect(ec2Mock.calls()).toHaveLength(0);
    });

    it('should answer 409 for a duplicate name', async () => {
      // Arrange
      ec2Mock.on(CreateKeyPairCommand).rejects(
        Object.assign(new Error('The keypair already exists'), {
          name: 'InvalidKeyPair.Duplicate',
          $metadata: { httpStatusCode: 400 },
        }),
      );

      // Act
      const response = await callRoutes(routes, '/', 'POST', { keyName: 'deploy' });

      // Assert
      expect(response.status).toBe(409);
    });
  });

  describe('POST /import', () => {
    it('should send the public key text as bytes', async () => {
      // Arrange
      ec2Mock.on(ImportKeyPairCommand).resolves({
        KeyPairId: KEY_PAIR_ID,
        KeyName: 'laptop',
        KeyFingerprint: 'SHA256:xyz',
      });

      // Act
      const response = await callRoutes(routes, '/import', 'POST', {
        keyName: 'laptop',
        publicKeyMaterial: '  ssh-ed25519 AAAAC3Nza me@laptop\n',
      });

      // Assert
      expect(response.status).toBe(201);
      const input = ec2Mock.commandCalls(ImportKeyPairCommand)[0]?.args[0].input;
      expect(new TextDecoder().decode(input?.PublicKeyMaterial)).toBe(
        'ssh-ed25519 AAAAC3Nza me@laptop',
      );
    });
  });

  describe('DELETE /:keyPairId', () => {
    it('should delete the key pair by its ID', async () => {
      // Arrange
      ec2Mock.on(DeleteKeyPairCommand).resolves({ Return: true });

      // Act
      const response = await callRoutes(routes, `/${KEY_PAIR_ID}`, 'DELETE');

      // Assert
      expect(response).toEqual({ status: 204, body: null });
      expect(ec2Mock.commandCalls(DeleteKeyPairCommand)[0]?.args[0].input).toEqual({
        KeyPairId: KEY_PAIR_ID,
      });
    });
  });
});
