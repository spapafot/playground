import { type TagDraft, toTagMap } from '../../../utils/tags';
import { hasTagErrors, validateEventBridgeTags } from '../eventbridge-tags';
import { parseJsonObject } from '../rule-wizard/rule-wizard-model';
import type {
  CreateRegistryInput,
  CreateSchemaInput,
  RegistrySettings,
  SchemaDetail,
  SchemaType,
  UpdateSchemaInput,
} from './schema-types';

const MAX_REGISTRY_NAME_LENGTH = 64;
const MAX_SCHEMA_NAME_LENGTH = 385;
const MAX_DESCRIPTION_LENGTH = 256;
const MAX_CONTENT_LENGTH = 100_000;
const REGISTRY_NAME_PATTERN = /^[.\-_A-Za-z0-9]+$/;
const SCHEMA_NAME_PATTERN = /^[.\-_A-Za-z0-9@]+$/;

export const REGISTRY_NAME_CONSTRAINT = `Up to ${MAX_REGISTRY_NAME_LENGTH} characters: letters, numbers, periods (.), hyphens (-) and underscores (_).`;
export const SCHEMA_NAME_CONSTRAINT = `Up to ${MAX_SCHEMA_NAME_LENGTH} characters: letters, numbers, periods (.), hyphens (-), underscores (_) and at signs (@).`;

export interface RegistryFormValues {
  name: string;
  description: string;
  tags: TagDraft[];
}

export interface RegistryFormErrors {
  name?: string;
  description?: string;
  tags?: Array<string | null>;
}

export function validateRegistryForm(
  values: RegistryFormValues,
  isCreate: boolean,
): RegistryFormErrors {
  const errors: RegistryFormErrors = {};
  const name = values.name.trim();
  if (isCreate) {
    if (!name) errors.name = 'Enter a registry name.';
    else if (name.length > MAX_REGISTRY_NAME_LENGTH || !REGISTRY_NAME_PATTERN.test(name)) {
      errors.name = REGISTRY_NAME_CONSTRAINT;
    }
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  const tagErrors = validateEventBridgeTags(values.tags);
  if (hasTagErrors(tagErrors)) errors.tags = tagErrors;
  return errors;
}

export function buildRegistrySettings(values: RegistryFormValues): RegistrySettings {
  return { description: values.description.trim() || undefined, tags: toTagMap(values.tags) };
}

export function buildCreateRegistryInput(values: RegistryFormValues): CreateRegistryInput {
  return { name: values.name.trim(), ...buildRegistrySettings(values) };
}

export type ContentSource = 'template' | 'discover';

export interface SchemaFormValues {
  name: string;
  registryName: string;
  description: string;
  type: SchemaType;
  content: string;
}

export interface SchemaFormErrors {
  name?: string;
  registryName?: string;
  description?: string;
  content?: string;
}

function validateContent(content: string): string | undefined {
  if (!content.trim()) return 'Enter the schema definition.';
  if (content.length > MAX_CONTENT_LENGTH) {
    return `The schema can have up to ${MAX_CONTENT_LENGTH} characters.`;
  }
  return parseJsonObject(content) ? undefined : 'The schema must be a JSON object.';
}

export function validateSchemaForm(values: SchemaFormValues, isCreate: boolean): SchemaFormErrors {
  const errors: SchemaFormErrors = {};
  if (isCreate) {
    const name = values.name.trim();
    if (!name) errors.name = 'Enter a schema name.';
    else if (name.length > MAX_SCHEMA_NAME_LENGTH || !SCHEMA_NAME_PATTERN.test(name)) {
      errors.name = SCHEMA_NAME_CONSTRAINT;
    }
    if (!values.registryName) errors.registryName = 'Choose a schema registry.';
  }
  if (values.description.length > MAX_DESCRIPTION_LENGTH) {
    errors.description = `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`;
  }
  const contentError = validateContent(values.content);
  if (contentError) errors.content = contentError;
  return errors;
}

export function hasFormErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}

export function buildCreateSchemaInput(values: SchemaFormValues): CreateSchemaInput {
  return {
    name: values.name.trim(),
    type: values.type,
    content: values.content,
    description: values.description.trim() || undefined,
  };
}

/**
 * Changed content makes a new version; otherwise only the description is sent. `opened` are the
 * values that the form got from `schema`.
 */
export function buildUpdateSchemaInput(
  values: SchemaFormValues,
  opened: SchemaFormValues,
  schema: SchemaDetail,
): UpdateSchemaInput {
  const description = values.description.trim() || undefined;
  const loaded = {
    version: schema.version,
    description: opened.description.trim() || undefined,
  };
  if (values.content === opened.content && values.type === opened.type) {
    return { description, loaded };
  }
  return { description, type: values.type, content: values.content, loaded };
}
