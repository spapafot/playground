import { API_BASE_PATH, request } from '../../../api/client';
import type {
  CodeBindingLanguage,
  CodeBindingStatus,
  CreateRegistryInput,
  CreateSchemaInput,
  RegistryDetail,
  RegistrySummary,
  SchemaDetail,
  SchemaSummary,
  SchemaType,
  UpdateSchemaInput,
} from './schema-types';

const REGISTRIES_PATH = '/eventbridge/schema-registries';

function registryPath(registryName: string): string {
  return `${REGISTRIES_PATH}/${encodeURIComponent(registryName)}`;
}

function schemaPath(registryName: string, schemaName: string): string {
  return `${registryPath(registryName)}/schemas/${encodeURIComponent(schemaName)}`;
}

function versionQuery(version: string | undefined): string {
  return version ? `?version=${encodeURIComponent(version)}` : '';
}

/** Plain URL for an anchor: the browser downloads the zip archive without going through fetch. */
export function codeBindingDownloadUrl(
  registryName: string,
  schemaName: string,
  language: CodeBindingLanguage,
  version: string,
): string {
  const path = `${schemaPath(registryName, schemaName)}/code-bindings/${language}/source`;
  return `${API_BASE_PATH}${path}${versionQuery(version)}`;
}

export const schemasApi = {
  listRegistries: async (): Promise<RegistrySummary[]> =>
    (await request<{ registries: RegistrySummary[] }>(REGISTRIES_PATH)).registries,

  getRegistry: async (registryName: string): Promise<RegistryDetail> =>
    (await request<{ registry: RegistryDetail }>(registryPath(registryName))).registry,

  createRegistry: (input: CreateRegistryInput): Promise<{ arn: string }> =>
    request<{ arn: string }>(REGISTRIES_PATH, { method: 'POST', body: input }),

  updateRegistry: (registryName: string, description: string | undefined): Promise<void> =>
    request<void>(registryPath(registryName), { method: 'PUT', body: { description } }),

  setRegistryTags: (registryName: string, tags: Record<string, string>): Promise<void> =>
    request<void>(`${registryPath(registryName)}/tags`, { method: 'PUT', body: { tags } }),

  deleteRegistry: (registryName: string): Promise<void> =>
    request<void>(registryPath(registryName), { method: 'DELETE' }),

  /** With keywords, only the schemas whose name or content holds them. */
  listSchemas: async (registryName: string, keywords = ''): Promise<SchemaSummary[]> => {
    const query = keywords ? `?keywords=${encodeURIComponent(keywords)}` : '';
    const path = `${registryPath(registryName)}/schemas${query}`;
    return (await request<{ schemas: SchemaSummary[] }>(path)).schemas;
  },

  getSchema: async (
    registryName: string,
    schemaName: string,
    version: string | undefined,
  ): Promise<SchemaDetail> =>
    (
      await request<{ schema: SchemaDetail }>(
        `${schemaPath(registryName, schemaName)}${versionQuery(version)}`,
      )
    ).schema,

  createSchema: (registryName: string, input: CreateSchemaInput): Promise<{ version: string }> =>
    request<{ version: string }>(`${registryPath(registryName)}/schemas`, {
      method: 'POST',
      body: input,
    }),

  updateSchema: (
    registryName: string,
    schemaName: string,
    input: UpdateSchemaInput,
  ): Promise<{ version: string }> =>
    request<{ version: string }>(schemaPath(registryName, schemaName), {
      method: 'PUT',
      body: input,
    }),

  setSchemaTags: (
    registryName: string,
    schemaName: string,
    tags: Record<string, string>,
  ): Promise<void> =>
    request<void>(`${schemaPath(registryName, schemaName)}/tags`, {
      method: 'PUT',
      body: { tags },
    }),

  deleteSchema: (registryName: string, schemaName: string): Promise<void> =>
    request<void>(schemaPath(registryName, schemaName), { method: 'DELETE' }),

  deleteSchemaVersion: (registryName: string, schemaName: string, version: string): Promise<void> =>
    request<void>(
      `${schemaPath(registryName, schemaName)}/versions/${encodeURIComponent(version)}`,
      { method: 'DELETE' },
    ),

  discoverSchema: async (event: string, type: SchemaType): Promise<string> =>
    (
      await request<{ content: string }>('/eventbridge/schema-discovery', {
        method: 'POST',
        body: { event, type },
      })
    ).content,

  exportSchema: async (
    registryName: string,
    schemaName: string,
    version: string | undefined,
  ): Promise<string> =>
    (
      await request<{ content: string }>(
        `${schemaPath(registryName, schemaName)}/export${versionQuery(version)}`,
      )
    ).content,

  generateCodeBinding: async (
    registryName: string,
    schemaName: string,
    language: CodeBindingLanguage,
    version: string,
  ): Promise<CodeBindingStatus> =>
    (
      await request<{ codeBinding: CodeBindingStatus }>(
        `${schemaPath(registryName, schemaName)}/code-bindings`,
        { method: 'POST', body: { language, version } },
      )
    ).codeBinding,

  getCodeBinding: async (
    registryName: string,
    schemaName: string,
    language: CodeBindingLanguage,
    version: string,
  ): Promise<CodeBindingStatus> =>
    (
      await request<{ codeBinding: CodeBindingStatus }>(
        `${schemaPath(registryName, schemaName)}/code-bindings/${language}${versionQuery(version)}`,
      )
    ).codeBinding,
};
