import { z } from 'zod';

export const encryptionSchema = z.object({
  type: z.enum(['AES256', 'aws:kms']),
  kmsKeyId: z.string().min(1).optional(),
});

/** The default encryption a form sends. */
export type EncryptionInput = z.infer<typeof encryptionSchema>;

/** The default encryption of a bucket, a table or an index. */
export interface Encryption {
  type: EncryptionInput['type'];
  kmsKeyId: string | null;
}

/** S3 reports SSE-S3 when a resource names no algorithm. */
export function toEncryption(
  algorithm: string | undefined,
  kmsKeyId: string | undefined,
): Encryption {
  return { type: algorithm === 'aws:kms' ? 'aws:kms' : 'AES256', kmsKeyId: kmsKeyId ?? null };
}
