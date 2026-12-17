import { z } from 'zod';

/** One object, or one version of it. */
export interface ObjectRef {
  bucket: string;
  key: string;
  versionId?: string;
}

/** How the SDK names the same thing. */
export function toSdkRef({ bucket, key, versionId }: ObjectRef) {
  return { Bucket: bucket, Key: key, VersionId: versionId };
}

/** The query of every route about one object. */
export const objectRefSchema = z.object({
  key: z.string().min(1),
  versionId: z.string().min(1).optional(),
});
