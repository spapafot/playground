import { DescribeKeyCommand, type KeyMetadata, type KMSClient } from '@aws-sdk/client-kms';

export const NOT_FOUND = 'NotFoundException';

export interface KmsServiceOptions {
  getClient: () => KMSClient;
}

export function toIso(date: Date | undefined): string | null {
  return date ? date.toISOString() : null;
}

export function isNotFound(error: unknown): boolean {
  return error instanceof Error && error.name === NOT_FOUND;
}

/** A 400 with an AWS error name, so the global error handler maps it like the emulator's own. */
export function awsError(name: string, message: string): Error {
  return Object.assign(new Error(message), { name, $metadata: { httpStatusCode: 400 } });
}

export async function describeKeyMetadata(client: KMSClient, keyId: string): Promise<KeyMetadata> {
  const response = await client.send(new DescribeKeyCommand({ KeyId: keyId }));
  if (!response.KeyMetadata) throw awsError(NOT_FOUND, `Key '${keyId}' does not exist`);
  return response.KeyMetadata;
}
