import { generateKeyPairSync } from 'node:crypto';
import {
  DeleteKeyPairCommand,
  GetKeyPairCommand,
  ImportKeyPairCommand,
  LightsailClient,
} from '@aws-sdk/client-lightsail';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createTestLightsailContext } from '../lightsail-test-context.js';
import {
  deleteKeyPair,
  importKeyPair,
  toImportablePublicKey,
  toKeyPairSummary,
  toPrivateKeyPem,
} from './key-pairs-service.js';

const lightsailMock = mockClient(LightsailClient);
const context = createTestLightsailContext();
const PEM = '-----BEGIN RSA PRIVATE KEY-----\nMIIEpAIB\n-----END RSA PRIVATE KEY-----';

function sshString(value: Buffer): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(value.length);
  return Buffer.concat([length, value]);
}

/** The base64 key of an ssh-rsa or ssh-ed25519 public key, as in an OpenSSH .pub line. */
function openSshKey(type: 'ssh-rsa' | 'ssh-ed25519'): string {
  if (type === 'ssh-ed25519') {
    return sshString(Buffer.from(type)).toString('base64') + 'AAAAIEJzZFLnHNnT3lFq';
  }
  const { publicKey } = generateKeyPairSync('rsa', { modulusLength: 1024 });
  const jwk = publicKey.export({ format: 'jwk' });
  const exponent = Buffer.from(jwk.e ?? '', 'base64url');
  const modulus = Buffer.concat([Buffer.from([0]), Buffer.from(jwk.n ?? '', 'base64url')]);
  return Buffer.concat([
    sshString(Buffer.from(type)),
    sshString(exponent),
    sshString(modulus),
  ]).toString('base64');
}

const RSA_KEY = openSshKey('ssh-rsa');

beforeEach(() => {
  lightsailMock.reset();
});

describe('toImportablePublicKey', () => {
  it('should take the base64 key from an OpenSSH line with a comment', () => {
    expect(toImportablePublicKey(`ssh-rsa ${RSA_KEY} me@laptop\n`)).toBe(RSA_KEY);
  });

  it('should accept the base64 key alone', () => {
    expect(toImportablePublicKey(RSA_KEY)).toBe(RSA_KEY);
  });

  it.each([
    ['an ed25519 key', `ssh-ed25519 ${openSshKey('ssh-ed25519')} me@laptop`],
    ['a line whose key is of another type', `ssh-rsa ${openSshKey('ssh-ed25519')}`],
    ['text that is not base64', 'not a key'],
    ['a PEM private key', PEM],
  ])('should refuse %s', (_label, text) => {
    expect(toImportablePublicKey(text)).toBeNull();
  });
});

describe('toPrivateKeyPem', () => {
  it('should keep PEM text and decode base64-encoded PEM text', () => {
    expect(toPrivateKeyPem(PEM)).toBe(PEM);
    expect(toPrivateKeyPem(Buffer.from(PEM).toString('base64'))).toBe(PEM);
  });
});

describe('toKeyPairSummary', () => {
  it('should mark the Lightsail default key pair', () => {
    // Act
    const summary = toKeyPairSummary({
      name: 'LightsailDefaultKeyPair',
      fingerprint: '1a:64',
      createdAt: new Date('2026-11-21T13:12:14.177Z'),
    });

    // Assert
    expect(summary).toEqual({
      name: 'LightsailDefaultKeyPair',
      arn: null,
      createdAt: '2026-11-21T13:12:14.177Z',
      fingerprint: '1a:64',
      isDefault: true,
      tags: [],
    });
  });
});

describe('importKeyPair', () => {
  it('should send the base64 part of the pasted line', async () => {
    // Arrange
    lightsailMock.on(ImportKeyPairCommand).resolves({});
    lightsailMock.on(GetKeyPairCommand).resolves({ keyPair: { name: 'lc-ls-inst-laptop' } });

    // Act
    const keyPair = await importKeyPair(context, 'lc-ls-inst-laptop', `ssh-rsa ${RSA_KEY} me`);

    // Assert
    expect(lightsailMock.commandCalls(ImportKeyPairCommand)[0]?.args[0].input).toEqual({
      keyPairName: 'lc-ls-inst-laptop',
      publicKeyBase64: RSA_KEY,
    });
    expect(keyPair.name).toBe('lc-ls-inst-laptop');
  });

  it('should refuse a key that is not ssh-rsa without calling the emulator', async () => {
    // Act
    const result = importKeyPair(context, 'lc-ls-inst-laptop', 'ssh-ed25519 AAAAC3 me');

    // Assert
    await expect(result).rejects.toMatchObject({ name: 'InvalidInputException' });
    expect(lightsailMock.commandCalls(ImportKeyPairCommand)).toHaveLength(0);
  });
});

describe('deleteKeyPair', () => {
  it('should pass the fingerprint for the default key pair only', async () => {
    // Arrange
    lightsailMock.on(GetKeyPairCommand).resolves({
      keyPair: { name: 'LightsailDefaultKeyPair', fingerprint: '1a:64' },
    });
    lightsailMock.on(DeleteKeyPairCommand).resolves({});

    // Act
    await deleteKeyPair(context, 'LightsailDefaultKeyPair');
    await deleteKeyPair(context, 'lc-ls-inst-laptop');

    // Assert
    expect(
      lightsailMock.commandCalls(DeleteKeyPairCommand).map((call) => call.args[0].input),
    ).toEqual([
      { keyPairName: 'LightsailDefaultKeyPair', expectedFingerprint: '1a:64' },
      { keyPairName: 'lc-ls-inst-laptop', expectedFingerprint: undefined },
    ]);
    expect(lightsailMock.commandCalls(GetKeyPairCommand)).toHaveLength(1);
  });
});
