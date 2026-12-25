import {
  GetIndexCommand,
  UpdateMetadataConfigurationCommand,
  type TextSearchConfiguration,
} from '@aws-sdk/client-s3vectors';
import { z } from 'zod';
import { assertLoadedConfiguration } from '../s3-named-items.js';
import type { S3AreaContext } from '../shared/s3-area-context.js';
import type { VectorIndexId } from './vector-indexes-service.js';

/** The languages S3 Vectors has a text analyzer for. */
export const TEXT_SEARCH_LANGUAGES = [
  'de',
  'en',
  'es',
  'fr',
  'it',
  'ja',
  'ko',
  'nl',
  'pt',
  'zh',
] as const;

export const metadataKeySchema = z.string().min(1);

export const textSearchFieldSchema = z.object({
  metadataKey: metadataKeySchema,
  /** Null for the language-neutral analyzer. */
  language: z.enum(TEXT_SEARCH_LANGUAGES).nullable(),
});

export const textSearchFieldsSchema = z
  .array(textSearchFieldSchema)
  .refine((fields) => new Set(fields.map((field) => field.metadataKey)).size === fields.length, {
    message: 'Each full-text search field needs its own metadata key',
  });

export type TextSearchFieldInput = z.infer<typeof textSearchFieldSchema>;

export interface TextSearchField {
  metadataKey: string;
  language: string | null;
  /** BUILDING while S3 indexes the field's existing values, then ACTIVE. */
  status: string;
}

export function toTextSearchFields(
  configurations: TextSearchConfiguration[] | undefined,
): TextSearchField[] {
  return (configurations ?? []).map((configuration) => ({
    metadataKey: configuration.metadataKey ?? '',
    language: configuration.language ?? null,
    status: configuration.status ?? '',
  }));
}

export function toSdkTextSearchFields(fields: TextSearchFieldInput[]): TextSearchConfiguration[] {
  return fields.map(({ metadataKey, language }) => ({
    metadataKey,
    language: language ?? undefined,
  }));
}

/** The emulator replaces a field with the same metadata key, so a taken key is refused here. */
export async function addTextSearchField(
  context: S3AreaContext,
  id: VectorIndexId,
  field: TextSearchFieldInput,
): Promise<void> {
  const { index } = await context.s3Vectors().send(new GetIndexCommand(id));
  const fields = toTextSearchFields(index?.metadataConfiguration?.textSearchConfigurations);
  assertLoadedConfiguration({
    itemLabel: 'full-text search field',
    name: field.metadataKey,
    ownerLabel: 'vector index',
    loaded: null,
    stored: fields.find(({ metadataKey }) => metadataKey === field.metadataKey),
  });
  await context.s3Vectors().send(
    new UpdateMetadataConfigurationCommand({
      ...id,
      add: { textSearchConfigurations: toSdkTextSearchFields([field]) },
    }),
  );
}

export async function removeTextSearchField(
  context: S3AreaContext,
  id: VectorIndexId,
  metadataKey: string,
): Promise<void> {
  await context.s3Vectors().send(
    new UpdateMetadataConfigurationCommand({
      ...id,
      delete: { textSearchConfigurations: [{ metadataKey }] },
    }),
  );
}
