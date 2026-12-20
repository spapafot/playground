import {
  DeleteImportedKeyMaterialCommand,
  GetParametersForImportCommand,
  ImportKeyMaterialCommand,
  paginateListKeyRotations,
  type RotationsListEntry,
} from '@aws-sdk/client-kms';
import { awsError, describeKeyMetadata, type KmsServiceOptions, toIso } from '../kms-common.js';
import { prepareKeyMaterial, WRAPPING_KEY_SPEC, wrapKeyMaterial } from './wrap-key-material.js';

export type ImportType = 'EXISTING_KEY_MATERIAL' | 'NEW_KEY_MATERIAL';

export interface KeyMaterial {
  keyMaterialId: string | null;
  description: string | null;
  /** IMPORTED or PENDING_IMPORT. */
  importState: string | null;
  /** CURRENT, NON_CURRENT or PENDING_ROTATION. */
  keyMaterialState: string | null;
  expirationModel: string | null;
  validTo: string | null;
  rotationDate: string | null;
  rotationType: string | null;
}

export interface ImportKeyMaterialInput {
  /** The plaintext key material, base64. */
  material: string;
  /** Null when the key material does not expire. */
  expiresAt: string | null;
  importType: ImportType;
  description?: string | undefined;
}

const SYMMETRIC_KEY_SPEC = 'SYMMETRIC_DEFAULT';

export function toKeyMaterial(entry: RotationsListEntry): KeyMaterial {
  return {
    keyMaterialId: entry.KeyMaterialId ?? null,
    description: entry.KeyMaterialDescription ?? null,
    importState: entry.ImportState ?? null,
    keyMaterialState: entry.KeyMaterialState ?? null,
    expirationModel: entry.ExpirationModel ?? null,
    validTo: toIso(entry.ValidTo),
    rotationDate: toIso(entry.RotationDate),
    rotationType: entry.RotationType ?? null,
  };
}

export function createKeyMaterialService({ getClient }: KmsServiceOptions) {
  /**
   * Every key material of a symmetric key with imported material, rotations included. KMS lists
   * key materials of symmetric encryption keys only.
   */
  async function listKeyMaterials(keyId: string): Promise<KeyMaterial[]> {
    const materials: KeyMaterial[] = [];
    const pages = paginateListKeyRotations(
      { client: getClient() },
      { KeyId: keyId, IncludeKeyMaterial: 'ALL_KEY_MATERIAL' },
    );
    for await (const page of pages) {
      materials.push(...(page.Rotations ?? []).map(toKeyMaterial));
    }
    return materials;
  }

  async function importKeyMaterial(
    keyId: string,
    input: ImportKeyMaterialInput,
  ): Promise<{ keyMaterialId: string | null }> {
    const metadata = await describeKeyMetadata(getClient(), keyId);
    if (metadata.Origin !== 'EXTERNAL') {
      throw awsError('ValidationException', 'Only keys with imported key material take imports.');
    }
    const keySpec = metadata.KeySpec ?? SYMMETRIC_KEY_SPEC;
    if (input.importType === 'NEW_KEY_MATERIAL' && keySpec !== SYMMETRIC_KEY_SPEC) {
      throw awsError(
        'ValidationException',
        'Only symmetric encryption keys take new key material for rotation.',
      );
    }
    // Check the material before asking for import parameters
    const material = prepareKeyMaterial(keySpec, Buffer.from(input.material, 'base64'));
    const parameters = await getClient().send(
      new GetParametersForImportCommand({
        KeyId: keyId,
        WrappingAlgorithm: material.wrappingAlgorithm,
        WrappingKeySpec: WRAPPING_KEY_SPEC,
      }),
    );
    if (!parameters.PublicKey || !parameters.ImportToken) {
      throw new Error('GetParametersForImport answered without a wrapping key.');
    }
    const response = await getClient().send(
      new ImportKeyMaterialCommand({
        KeyId: keyId,
        ImportToken: parameters.ImportToken,
        EncryptedKeyMaterial: wrapKeyMaterial(parameters.PublicKey, material),
        ExpirationModel: input.expiresAt ? 'KEY_MATERIAL_EXPIRES' : 'KEY_MATERIAL_DOES_NOT_EXPIRE',
        ValidTo: input.expiresAt ? new Date(input.expiresAt) : undefined,
        // KMS takes an import type and a description on symmetric keys only
        ImportType: keySpec === SYMMETRIC_KEY_SPEC ? input.importType : undefined,
        KeyMaterialDescription:
          keySpec === SYMMETRIC_KEY_SPEC && input.description ? input.description : undefined,
      }),
    );
    return { keyMaterialId: response.KeyMaterialId ?? null };
  }

  /** Without an ID, KMS deletes the current key material and the key turns Pending import. */
  async function deleteKeyMaterial(keyId: string, keyMaterialId?: string): Promise<void> {
    await getClient().send(
      new DeleteImportedKeyMaterialCommand({ KeyId: keyId, KeyMaterialId: keyMaterialId }),
    );
  }

  return { listKeyMaterials, importKeyMaterial, deleteKeyMaterial };
}

export type KeyMaterialService = ReturnType<typeof createKeyMaterialService>;
