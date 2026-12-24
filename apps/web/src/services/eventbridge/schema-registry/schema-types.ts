export const AWS_EVENTS_REGISTRY = 'aws.events';

export const SCHEMA_TYPES = ['OpenApi3', 'JSONSchemaDraft4'] as const;
export type SchemaType = (typeof SCHEMA_TYPES)[number];

export const CODE_BINDING_LANGUAGES = ['Java8', 'Python36', 'TypeScript3', 'Go1'] as const;
export type CodeBindingLanguage = (typeof CODE_BINDING_LANGUAGES)[number];

export interface RegistrySummary {
  name: string;
  arn: string;
  isAwsManaged: boolean;
}

export interface RegistryDetail extends RegistrySummary {
  description: string | null;
  tags: Record<string, string>;
}

export interface SchemaSummary {
  name: string;
  registryName: string;
  versionCount: number;
  modifiedAt: string | null;
}

export interface SchemaVersionSummary {
  version: string;
  type: string;
}

export interface SchemaDetail {
  name: string;
  registryName: string;
  arn: string | null;
  description: string | null;
  type: string;
  version: string;
  versionCreatedAt: string | null;
  modifiedAt: string | null;
  content: string;
  versions: SchemaVersionSummary[];
  tags: Record<string, string>;
}

export interface RegistrySettings {
  description?: string;
  tags?: Record<string, string>;
}

export interface CreateRegistryInput extends RegistrySettings {
  name: string;
}

export interface CreateSchemaInput {
  name: string;
  type: SchemaType;
  content: string;
  description?: string;
}

export interface UpdateSchemaInput {
  description?: string;
  type?: SchemaType;
  content?: string;
  /** What the edit started from: the description is a difference, and the content a new version. */
  loaded: { version: string; description?: string };
}

export interface CodeBindingStatus {
  status: string;
  version: string;
}
