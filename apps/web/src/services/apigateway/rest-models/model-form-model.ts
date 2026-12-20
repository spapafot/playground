const MAX_NAME_LENGTH = 128;
const MAX_DESCRIPTION_LENGTH = 1024;
const MODEL_NAME_PATTERN = /^[A-Za-z0-9]+$/;
const CONTENT_TYPE_PATTERN = /^[\w.+-]+\/[\w.+*-]+$/;
const SCHEMA_INDENT = 2;

/** The console's starting schema for a new model. */
export const DEFAULT_MODEL_SCHEMA = JSON.stringify(
  {
    $schema: 'http://json-schema.org/draft-04/schema#',
    title: 'MyModel',
    type: 'object',
    properties: {},
  },
  null,
  SCHEMA_INDENT,
);

export interface ModelFormValues {
  name: string;
  description: string;
  contentType: string;
  schema: string;
}

export interface ModelFormErrors {
  name?: string;
  description?: string;
  contentType?: string;
  schema?: string;
}

function isJsonObject(value: string): boolean {
  try {
    const parsed: unknown = JSON.parse(value);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed);
  } catch {
    return false;
  }
}

/** Shows a stored schema indented, as it was most likely written. */
export function formatSchema(schema: string): string {
  try {
    return JSON.stringify(JSON.parse(schema), null, SCHEMA_INDENT);
  } catch {
    return schema;
  }
}

export function validateModel(values: ModelFormValues, takenNames: string[]): ModelFormErrors {
  const errors: ModelFormErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'Enter a model name.';
  else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `The name can have up to ${MAX_NAME_LENGTH} characters.`;
  } else if (!MODEL_NAME_PATTERN.test(name)) {
    errors.name = 'Model names can contain only letters and numbers.';
  } else if (takenNames.includes(name)) {
    errors.name = `A model named ${name} already exists in this API.`;
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  if (!CONTENT_TYPE_PATTERN.test(values.contentType.trim())) {
    errors.contentType = 'Enter a content type such as application/json.';
  }
  if (!isJsonObject(values.schema)) {
    errors.schema = 'Enter the model schema as a JSON object.';
  }
  return errors;
}

export function hasModelErrors(errors: ModelFormErrors): boolean {
  return Object.values(errors).some(Boolean);
}
