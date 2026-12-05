import type { BlueprintType } from '../build-assess-types';
import { validateName } from './project-form';

const JSON_INDENT = 2;

/** A draft-07 schema with a class, a description and one example field. */
export function schemaTemplate(): string {
  return JSON.stringify(
    {
      $schema: 'http://json-schema.org/draft-07/schema#',
      description: 'A short description of the files this blueprint reads',
      class: 'MyClass',
      type: 'object',
      definitions: {},
      properties: {
        example_field: {
          type: 'string',
          inferenceType: 'explicit',
          instruction: 'What to extract into this field',
        },
      },
    },
    null,
    JSON_INDENT,
  );
}

export interface BlueprintFormValues {
  name: string;
  type: BlueprintType;
  schema: string;
}

export interface BlueprintFormErrors {
  name: string | null;
  schema: string | null;
}

/** The emulator stores any text as the schema; Playground asks for a JSON object. */
export function validateSchema(schema: string): string | null {
  if (!schema.trim()) return 'Enter the schema.';
  try {
    const parsed: unknown = JSON.parse(schema);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return 'The schema must be a JSON object.';
    }
    return null;
  } catch {
    return 'The schema is not valid JSON.';
  }
}

export function validateBlueprintForm(values: BlueprintFormValues): BlueprintFormErrors {
  return { name: validateName(values.name, 'blueprint'), schema: validateSchema(values.schema) };
}

/** The stored schema, indented for the editor when it is JSON. */
export function formatSchema(schema: string): string {
  try {
    return JSON.stringify(JSON.parse(schema), null, JSON_INDENT);
  } catch {
    return schema;
  }
}
