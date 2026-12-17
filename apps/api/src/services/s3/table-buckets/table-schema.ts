import { GetObjectCommand } from '@aws-sdk/client-s3';
import { z } from 'zod';
import { nullWhenMissing, hasErrorName } from '../shared/s3-area-common.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';

export interface TableColumn {
  name: string;
  /** An Iceberg type. Nested types are JSON text. */
  type: string;
  isRequired: boolean;
}

/** The part of an Iceberg metadata file that describes the current columns. */
const metadataSchema = z.object({
  'current-schema-id': z.number(),
  schemas: z.array(
    z.object({
      'schema-id': z.number(),
      fields: z.array(z.object({ name: z.string(), required: z.boolean(), type: z.unknown() })),
    }),
  ),
});

function splitS3Uri(uri: string): { bucket: string; key: string } {
  const [, bucket = '', key = ''] = /^s3:\/\/([^/]+)\/(.+)$/.exec(uri) ?? [];
  return { bucket, key };
}

export function parseColumns(metadataText: string): TableColumn[] | null {
  const metadata = metadataSchema.safeParse(JSON.parse(metadataText));
  if (!metadata.success) return null;
  const { schemas } = metadata.data;
  const current = schemas.find(
    (schema) => schema['schema-id'] === metadata.data['current-schema-id'],
  );
  return (
    current?.fields.map(({ name, required, type }) => ({
      name,
      type: typeof type === 'string' ? type : JSON.stringify(type),
      isRequired: required,
    })) ?? null
  );
}

/** Reads the columns from the table's metadata file. A table without a schema has no file. */
export async function readTableColumns(
  context: S3AreaContext,
  metadataLocation: string | undefined,
): Promise<TableColumn[] | null> {
  if (!metadataLocation) return null;
  const { bucket, key } = splitS3Uri(metadataLocation);
  return nullWhenMissing(
    async () => {
      const object = await context.s3().send(new GetObjectCommand({ Bucket: bucket, Key: key }));
      const text = await object.Body?.transformToString();
      return text ? parseColumns(text) : null;
    },
    (error) => hasErrorName(error, 'NoSuchKey'),
  );
}
