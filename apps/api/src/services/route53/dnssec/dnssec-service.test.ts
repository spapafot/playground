import {
  CreateKeySigningKeyCommand,
  DeactivateKeySigningKeyCommand,
  DeleteKeySigningKeyCommand,
  EnableHostedZoneDNSSECCommand,
  GetDNSSECCommand,
  Route53Client,
} from '@aws-sdk/client-route-53';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDnssecService } from './dnssec-service.js';

const ZONE_ID = 'Z00000000000000000001';
const KMS_KEY = { arn: 'arn:aws:kms:us-east-1:000000000000:key/key-1', keyId: 'key-1' };
const route53Mock = mockClient(Route53Client);
const kms = { createKey: vi.fn(), deleteAlias: vi.fn(), scheduleDeletion: vi.fn() };
const service = createDnssecService(() => new Route53Client({}), kms);

beforeEach(() => {
  route53Mock.reset();
  vi.resetAllMocks();
  kms.createKey.mockResolvedValue(KMS_KEY);
});

describe('getDnssec', () => {
  it('should list the keys with their DS record', async () => {
    // Arrange
    route53Mock.on(GetDNSSECCommand).resolves({
      Status: { ServeSignature: 'SIGNING' },
      KeySigningKeys: [
        { Name: 'ksk_1', Status: 'ACTIVE', KmsArn: KMS_KEY.arn, DSRecord: '8379 13 2 ABC' },
      ],
    });

    // Act and assert
    await expect(service.getDnssec(ZONE_ID)).resolves.toMatchObject({
      status: 'SIGNING',
      statusMessage: null,
      keySigningKeys: [{ name: 'ksk_1', status: 'ACTIVE', dsRecord: '8379 13 2 ABC' }],
    });
  });
});

describe('enableSigning', () => {
  it('should create a key that signs, with the policy for Route 53', async () => {
    // Arrange
    route53Mock.on(CreateKeySigningKeyCommand).resolves({});
    route53Mock.on(EnableHostedZoneDNSSECCommand).resolves({});

    // Act
    await service.enableSigning(ZONE_ID, { name: 'ksk_1', kmsKey: { newAlias: 'dnssec' } });

    // Assert
    expect(kms.createKey).toHaveBeenCalledWith(
      expect.objectContaining({
        alias: 'dnssec',
        keySpec: 'ECC_NIST_P256',
        keyUsage: 'SIGN_VERIFY',
        policy: expect.stringContaining('dnssec-route53.amazonaws.com'),
      }),
    );
    expect(route53Mock.commandCalls(CreateKeySigningKeyCommand)[0]?.args[0].input).toMatchObject({
      HostedZoneId: ZONE_ID,
      Name: 'ksk_1',
      Status: 'ACTIVE',
      KeyManagementServiceArn: KMS_KEY.arn,
    });
    expect(route53Mock.commandCalls(EnableHostedZoneDNSSECCommand)).toHaveLength(1);
  });

  it('should sign with the keys that the zone has when no new one is given', async () => {
    // Arrange
    route53Mock.on(EnableHostedZoneDNSSECCommand).resolves({});

    // Act
    await service.enableSigning(ZONE_ID, null);

    // Assert
    expect(route53Mock.commandCalls(CreateKeySigningKeyCommand)).toHaveLength(0);
  });

  it('should remove the new key again when the zone is not signed', async () => {
    // Arrange
    route53Mock.on(CreateKeySigningKeyCommand).resolves({});
    route53Mock.on(DeactivateKeySigningKeyCommand).resolves({});
    route53Mock.on(DeleteKeySigningKeyCommand).resolves({});
    route53Mock.on(EnableHostedZoneDNSSECCommand).rejects(new Error('Not now'));

    // Act
    const enabling = service.enableSigning(ZONE_ID, {
      name: 'ksk_1',
      kmsKey: { arn: KMS_KEY.arn },
    });

    // Assert
    await expect(enabling).rejects.toThrow('Not now');
    expect(route53Mock.commandCalls(DeleteKeySigningKeyCommand)).toHaveLength(1);
    expect(kms.scheduleDeletion).not.toHaveBeenCalled();
  });

  it('should delete the new KMS key after the key that uses it when the zone is not signed', async () => {
    // Arrange
    const steps: string[] = [];
    route53Mock.on(CreateKeySigningKeyCommand).resolves({});
    route53Mock.on(DeactivateKeySigningKeyCommand).resolves({});
    route53Mock.on(DeleteKeySigningKeyCommand).callsFake(() => {
      steps.push('delete the key-signing key');
      return {};
    });
    route53Mock.on(EnableHostedZoneDNSSECCommand).rejects(new Error('Not now'));
    kms.deleteAlias.mockImplementation((alias: string) => steps.push(`delete alias ${alias}`));
    kms.scheduleDeletion.mockImplementation((id: string) => steps.push(`delete KMS key ${id}`));

    // Act
    const enabling = service.enableSigning(ZONE_ID, {
      name: 'ksk_1',
      kmsKey: { newAlias: 'dnssec' },
    });

    // Assert
    await expect(enabling).rejects.toThrow(/^Not now$/);
    expect(steps).toEqual([
      'delete the key-signing key',
      'delete alias dnssec',
      'delete KMS key key-1',
    ]);
  });

  it('should keep the new KMS key and name it when the key that uses it stays', async () => {
    // Arrange
    route53Mock.on(CreateKeySigningKeyCommand).resolves({});
    route53Mock.on(DeactivateKeySigningKeyCommand).rejects(new Error('No'));
    route53Mock.on(EnableHostedZoneDNSSECCommand).rejects(new Error('Not now'));

    // Act
    const enabling = service.enableSigning(ZONE_ID, {
      name: 'ksk_1',
      kmsKey: { newAlias: 'dnssec' },
    });

    // Assert
    await expect(enabling).rejects.toThrow(
      'Not now. The key-signing key ksk_1 was created. The customer managed key dnssec was created. Check the key-signing keys of the hosted zone and the keys in KMS.',
    );
    expect(kms.deleteAlias).not.toHaveBeenCalled();
    expect(kms.scheduleDeletion).not.toHaveBeenCalled();
  });
});

describe('createKey', () => {
  it('should delete the new KMS key when Route 53 refuses the key-signing key', async () => {
    // Arrange
    route53Mock.on(CreateKeySigningKeyCommand).rejects(new Error('Already exists'));

    // Act
    const creation = service.createKey(ZONE_ID, {
      name: 'ksk_1',
      isActive: false,
      kmsKey: { newAlias: 'dnssec' },
    });

    // Assert
    await expect(creation).rejects.toThrow('Already exists');
    expect(kms.deleteAlias).toHaveBeenCalledWith('dnssec');
    expect(kms.scheduleDeletion).toHaveBeenCalledWith('key-1', 7);
  });

  it('should say when the new KMS key stayed', async () => {
    // Arrange
    route53Mock.on(CreateKeySigningKeyCommand).rejects(new Error('Already exists'));
    kms.scheduleDeletion.mockRejectedValue(new Error('No'));

    // Act
    const creation = service.createKey(ZONE_ID, {
      name: 'ksk_1',
      isActive: false,
      kmsKey: { newAlias: 'dnssec' },
    });

    // Assert
    await expect(creation).rejects.toThrow(
      'Already exists. The customer managed key dnssec was created. Delete it in KMS.',
    );
  });
});
