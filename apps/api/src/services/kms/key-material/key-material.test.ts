import crypto from 'node:crypto';
import {
  DeleteImportedKeyMaterialCommand,
  DescribeKeyCommand,
  GetParametersForImportCommand,
  ImportKeyMaterialCommand,
  KMSClient,
  ListKeyRotationsCommand,
} from '@aws-sdk/client-kms';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach, describe, expect, it } from 'vitest';
import { createKeyMaterialService } from './key-material-service.js';
import { createKeyMaterialRoutes } from './routes.js';
import { prepareKeyMaterial, wrapKeyMaterial } from './wrap-key-material.js';

const kmsMock = mockClient(KMSClient);
const service = createKeyMaterialService({
  getClient: () => new KMSClient({ region: 'us-east-1' }),
});
const routes = createKeyMaterialRoutes(service);

const KEY_ID = '1234abcd-12ab-34cd-56ef-1234567890ab';
const MATERIAL_ID = 'b'.repeat(64);
const DAY_MS = 86_400_000;
// A small wrapping key keeps the tests fast; KMS's is RSA_4096
const wrappingKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const WRAPPING_PUBLIC_KEY = wrappingKeys.publicKey.export({ format: 'der', type: 'spki' });

function json(method: string, body: unknown): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

function externalKey(keySpec: string) {
  return { KeyMetadata: { KeyId: KEY_ID, Origin: 'EXTERNAL' as const, KeySpec: keySpec as never } };
}

function unwrapOaep(wrapped: Buffer): Buffer {
  return crypto.privateDecrypt(
    {
      key: wrappingKeys.privateKey,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256',
    },
    wrapped,
  );
}

beforeEach(() => {
  kmsMock.reset();
});

describe('prepareKeyMaterial', () => {
  it('should take 32 bytes for a symmetric key and wrap them with RSA-OAEP', () => {
    // Act
    const prepared = prepareKeyMaterial('SYMMETRIC_DEFAULT', Buffer.alloc(32, 1));

    // Assert
    expect(prepared.wrappingAlgorithm).toBe('RSAES_OAEP_SHA_256');
  });

  it('should refuse symmetric key material of another length with a plain message', () => {
    // Act
    const prepare = () => prepareKeyMaterial('SYMMETRIC_DEFAULT', Buffer.alloc(16));

    // Assert
    expect(prepare).toThrow(
      'Symmetric key material must be 256 bits (32 bytes). This file has 16 bytes.',
    );
  });

  it('should check HMAC key material against its spec range', () => {
    // Act
    const tooShort = () => prepareKeyMaterial('HMAC_384', Buffer.alloc(47));
    const prepared = prepareKeyMaterial('HMAC_384', Buffer.alloc(48));

    // Assert
    expect(tooShort).toThrow('HMAC_384 key material must be 48-128 bytes.');
    expect(prepared.bytes).toHaveLength(48);
  });

  it('should take a PEM private key on the right curve as PKCS #8 DER', () => {
    // Arrange
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
    const pem = privateKey.export({ format: 'pem', type: 'sec1' });

    // Act
    const prepared = prepareKeyMaterial('ECC_NIST_P256', Buffer.from(pem));

    // Assert
    expect(prepared.wrappingAlgorithm).toBe('RSA_AES_KEY_WRAP_SHA_256');
    expect(prepared.bytes).toEqual(privateKey.export({ format: 'der', type: 'pkcs8' }));
  });

  it('should refuse a private key of another curve or size', () => {
    // Arrange
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'secp384r1' });
    const der = privateKey.export({ format: 'der', type: 'pkcs8' });

    // Act
    const wrongCurve = () => prepareKeyMaterial('ECC_NIST_P256', der);
    const wrongType = () => prepareKeyMaterial('RSA_2048', der);
    const notAKey = () => prepareKeyMaterial('RSA_2048', Buffer.from('hello'));

    // Assert
    expect(wrongCurve).toThrow('elliptic curve private key on ECC_NIST_P256');
    expect(wrongType).toThrow('RSA private key of 2048 bits');
    expect(notAKey).toThrow('not a private key in PEM or DER format');
  });
});

describe('wrapKeyMaterial', () => {
  it('should wrap symmetric material so the wrapping private key opens it', () => {
    // Arrange
    const material = crypto.randomBytes(32);

    // Act
    const wrapped = wrapKeyMaterial(WRAPPING_PUBLIC_KEY, {
      bytes: material,
      wrappingAlgorithm: 'RSAES_OAEP_SHA_256',
    });

    // Assert
    expect(unwrapOaep(wrapped)).toEqual(material);
  });

  it('should wrap a private key in two layers: RSA-OAEP over an AES key, then AES-KWP', () => {
    // Arrange
    const material = crypto.randomBytes(200);
    const rsaLength = 256;

    // Act
    const wrapped = wrapKeyMaterial(WRAPPING_PUBLIC_KEY, {
      bytes: material,
      wrappingAlgorithm: 'RSA_AES_KEY_WRAP_SHA_256',
    });

    // Assert
    const aesKey = unwrapOaep(wrapped.subarray(0, rsaLength));
    const decipher = crypto.createDecipheriv(
      'id-aes256-wrap-pad',
      aesKey,
      Buffer.from('A65959A6', 'hex'),
    );
    const unwrapped = Buffer.concat([
      decipher.update(wrapped.subarray(rsaLength)),
      decipher.final(),
    ]);
    expect(unwrapped).toEqual(material);
  });
});

describe('KMS key material routes', () => {
  it('should list every key material of the key', async () => {
    // Arrange
    kmsMock.on(ListKeyRotationsCommand).resolves({
      Rotations: [
        {
          KeyMaterialId: MATERIAL_ID,
          KeyMaterialDescription: 'first',
          ImportState: 'IMPORTED',
          KeyMaterialState: 'CURRENT',
          ExpirationModel: 'KEY_MATERIAL_DOES_NOT_EXPIRE',
        },
      ],
    });

    // Act
    const response = await routes.request(`/keys/${KEY_ID}/key-material`);

    // Assert
    expect(await response.json()).toEqual({
      keyMaterials: [
        {
          keyMaterialId: MATERIAL_ID,
          description: 'first',
          importState: 'IMPORTED',
          keyMaterialState: 'CURRENT',
          expirationModel: 'KEY_MATERIAL_DOES_NOT_EXPIRE',
          validTo: null,
          rotationDate: null,
          rotationType: null,
        },
      ],
    });
    expect(kmsMock.commandCalls(ListKeyRotationsCommand)[0]?.args[0].input).toMatchObject({
      IncludeKeyMaterial: 'ALL_KEY_MATERIAL',
    });
  });

  it('should wrap the material and import it with its expiration date', async () => {
    // Arrange
    kmsMock.on(DescribeKeyCommand).resolves(externalKey('SYMMETRIC_DEFAULT'));
    kmsMock.on(GetParametersForImportCommand).resolves({
      PublicKey: WRAPPING_PUBLIC_KEY,
      ImportToken: new Uint8Array([9]),
    });
    kmsMock.on(ImportKeyMaterialCommand).resolves({ KeyMaterialId: MATERIAL_ID });
    const material = crypto.randomBytes(32);
    const expiresAt = new Date(Date.now() + DAY_MS).toISOString();

    // Act
    const response = await routes.request(
      `/keys/${KEY_ID}/key-material`,
      json('POST', {
        material: material.toString('base64'),
        expiresAt,
        importType: 'NEW_KEY_MATERIAL',
        description: 'second material',
      }),
    );

    // Assert
    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ keyMaterialId: MATERIAL_ID });
    const input = kmsMock.commandCalls(ImportKeyMaterialCommand)[0]?.args[0].input;
    expect(input).toMatchObject({
      KeyId: KEY_ID,
      ExpirationModel: 'KEY_MATERIAL_EXPIRES',
      ValidTo: new Date(expiresAt),
      ImportType: 'NEW_KEY_MATERIAL',
      KeyMaterialDescription: 'second material',
    });
    expect(unwrapOaep(Buffer.from(input?.EncryptedKeyMaterial ?? []))).toEqual(material);
  });

  it('should refuse bad material before it asks for import parameters', async () => {
    // Arrange
    kmsMock.on(DescribeKeyCommand).resolves(externalKey('SYMMETRIC_DEFAULT'));

    // Act
    const result = service.importKeyMaterial(KEY_ID, {
      material: Buffer.alloc(8).toString('base64'),
      expiresAt: null,
      importType: 'EXISTING_KEY_MATERIAL',
    });

    // Assert
    await expect(result).rejects.toMatchObject({
      name: 'ValidationException',
      $metadata: { httpStatusCode: 400 },
    });
    expect(kmsMock.commandCalls(GetParametersForImportCommand)).toHaveLength(0);
  });

  it('should refuse new key material for an asymmetric key', async () => {
    // Arrange
    kmsMock.on(DescribeKeyCommand).resolves(externalKey('RSA_2048'));

    // Act
    const result = service.importKeyMaterial(KEY_ID, {
      material: 'AA==',
      expiresAt: null,
      importType: 'NEW_KEY_MATERIAL',
    });

    // Assert
    await expect(result).rejects.toThrow('Only symmetric encryption keys take new key material');
  });

  it.each([
    [new Date(Date.now() - DAY_MS).toISOString(), 'in the past'],
    [new Date(Date.now() + 366 * DAY_MS).toISOString(), 'more than 365 days ahead'],
  ])('should refuse the expiration date %s (%s)', async (expiresAt) => {
    // Act
    const response = await routes.request(
      `/keys/${KEY_ID}/key-material`,
      json('POST', { material: 'AA==', expiresAt, importType: 'EXISTING_KEY_MATERIAL' }),
    );

    // Assert
    expect(response.status).toBe(400);
  });

  it('should delete one key material by its ID', async () => {
    // Arrange
    kmsMock.on(DeleteImportedKeyMaterialCommand).resolves({});

    // Act
    const response = await routes.request(
      `/keys/${KEY_ID}/key-material?keyMaterialId=${MATERIAL_ID}`,
      { method: 'DELETE' },
    );

    // Assert
    expect(response.status).toBe(204);
    expect(kmsMock.commandCalls(DeleteImportedKeyMaterialCommand)[0]?.args[0].input).toEqual({
      KeyId: KEY_ID,
      KeyMaterialId: MATERIAL_ID,
    });
  });
});
