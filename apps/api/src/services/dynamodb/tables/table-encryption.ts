import type { TableDescription } from '@aws-sdk/client-dynamodb';
import { DescribeKeyCommand } from '@aws-sdk/client-kms';
import { isErrorNamed } from '../dynamodb-common.js';
import type { DynamodbContext } from '../dynamodb-context.js';
import { invalidInput } from '../dynamodb-errors.js';
import { type EncryptionType, usesKmsKey } from './table-mappers.js';
import type { EncryptionInput } from './table-updates.js';

/** AWS managed (aws/dynamodb) or customer managed; only the key's KeyManager tells them apart. */
export async function encryptionTypeOf(
  context: DynamodbContext,
  description: TableDescription,
): Promise<EncryptionType> {
  const keyArn = description.SSEDescription?.KMSMasterKeyArn;
  if (!usesKmsKey(description) || !keyArn) return 'AWS_OWNED';
  try {
    const { KeyMetadata } = await context.kms().send(new DescribeKeyCommand({ KeyId: keyArn }));
    return KeyMetadata?.KeyManager === 'AWS' ? 'AWS_MANAGED' : 'CUSTOMER_MANAGED';
  } catch (error) {
    // A deleted key still names the customer's own key in the table description
    if (isErrorNamed(error, 'NotFoundException')) return 'CUSTOMER_MANAGED';
    throw error;
  }
}

/**
 * Refuses a customer managed key that does not exist or cannot encrypt, before DynamoDB answers
 * with its long "KMS validation error" text.
 */
export async function assertUsableKey(
  context: DynamodbContext,
  encryption: EncryptionInput | undefined,
): Promise<void> {
  if (encryption?.type !== 'CUSTOMER_MANAGED' || !encryption.kmsKeyId) return;
  const keyId = encryption.kmsKeyId;
  try {
    const { KeyMetadata } = await context.kms().send(new DescribeKeyCommand({ KeyId: keyId }));
    if (KeyMetadata?.KeyState !== 'Enabled') {
      throw invalidInput(`The AWS KMS key ${keyId} is not enabled.`);
    }
    if (KeyMetadata.KeySpec !== 'SYMMETRIC_DEFAULT' || KeyMetadata.KeyUsage !== 'ENCRYPT_DECRYPT') {
      throw invalidInput(`DynamoDB needs a symmetric encryption key. ${keyId} is not one.`);
    }
  } catch (error) {
    if (isErrorNamed(error, 'NotFoundException')) {
      throw invalidInput(`The AWS KMS key ${keyId} doesn't exist.`);
    }
    throw error;
  }
}
