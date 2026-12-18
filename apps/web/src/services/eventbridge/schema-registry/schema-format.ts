import type { CodeBindingLanguage, SchemaType } from './schema-types';

const JSON_INDENT = 2;

export const SCHEMA_TYPE_LABELS: Record<SchemaType, string> = {
  OpenApi3: 'OpenAPI 3.0',
  JSONSchemaDraft4: 'JSON Schema Draft 4',
};

export const CODE_BINDING_LANGUAGE_LABELS: Record<CodeBindingLanguage, string> = {
  Java8: 'Java 8+',
  Python36: 'Python 3.6+',
  TypeScript3: 'TypeScript 3+',
  Go1: 'Go 1+',
};

/** Pretty-prints JSON; text that does not parse is returned unchanged. */
export function formatJson(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, JSON_INDENT);
  } catch {
    return text;
  }
}

export function formatSchemaType(type: string): string {
  return SCHEMA_TYPE_LABELS[type as SchemaType] ?? type;
}

/** What a new schema starts with. */
export const SCHEMA_TEMPLATES: Record<SchemaType, string> = {
  OpenApi3: JSON.stringify(
    {
      openapi: '3.0.0',
      info: { version: '1.0.0', title: 'Event' },
      paths: {},
      components: {
        schemas: { Event: { type: 'object', properties: { id: { type: 'string' } } } },
      },
    },
    null,
    JSON_INDENT,
  ),
  JSONSchemaDraft4: JSON.stringify(
    {
      $schema: 'http://json-schema.org/draft-04/schema#',
      title: 'Event',
      type: 'object',
      properties: { id: { type: 'string' } },
    },
    null,
    JSON_INDENT,
  ),
};
