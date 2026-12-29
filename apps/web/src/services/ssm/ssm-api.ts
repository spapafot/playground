import { request } from '../../api/client';
import { nameSegment } from './ssm-paths';
import type {
  CreateParameterInput,
  DeletedParameters,
  LabelsChange,
  ParameterDetail,
  ParameterFilter,
  ParameterStoreSettings,
  ParameterSummary,
  ParameterValue,
  ParameterVersion,
  SavedParameter,
  TagsChange,
  UpdatedParameter,
  UpdateParameterInput,
} from './ssm-types';

const API_ROOT = '/ssm';

function parameterPath(name: string, suffix = ''): string {
  return `${API_ROOT}/parameters/${nameSegment(name)}${suffix}`;
}

export const ssmApi = {
  listParameters: async (filters: readonly ParameterFilter[]): Promise<ParameterSummary[]> => {
    const query =
      filters.length > 0 ? `?filters=${encodeURIComponent(JSON.stringify(filters))}` : '';
    return (await request<{ parameters: ParameterSummary[] }>(`${API_ROOT}/parameters${query}`))
      .parameters;
  },

  getParameter: async (name: string): Promise<ParameterDetail> =>
    (await request<{ parameter: ParameterDetail }>(parameterPath(name))).parameter,

  /** The plain text of a SecureString. Never keep it longer than its page is open. */
  getDecryptedValue: async (name: string, version: number): Promise<ParameterValue> =>
    (await request<{ value: ParameterValue }>(parameterPath(name, `/value?version=${version}`)))
      .value,

  createParameter: async (input: CreateParameterInput): Promise<SavedParameter> =>
    (
      await request<{ parameter: SavedParameter }>(`${API_ROOT}/parameters`, {
        method: 'POST',
        body: input,
      })
    ).parameter,

  updateParameter: async (name: string, input: UpdateParameterInput): Promise<UpdatedParameter> =>
    (
      await request<{ parameter: UpdatedParameter }>(parameterPath(name), {
        method: 'PUT',
        body: input,
      })
    ).parameter,

  deleteParameters: async (names: string[]): Promise<DeletedParameters> =>
    (
      await request<{ deletion: DeletedParameters }>(`${API_ROOT}/parameters/delete`, {
        method: 'POST',
        body: { names },
      })
    ).deletion,

  getHistory: async (name: string): Promise<ParameterVersion[]> =>
    (await request<{ versions: ParameterVersion[] }>(parameterPath(name, '/history'))).versions,

  setLabels: (name: string, version: number, change: LabelsChange): Promise<void> =>
    request<void>(parameterPath(name, `/versions/${version}/labels`), {
      method: 'PUT',
      body: change,
    }),

  getTags: async (name: string): Promise<Record<string, string>> =>
    (await request<{ tags: Record<string, string> }>(parameterPath(name, '/tags'))).tags,

  setTags: (name: string, change: TagsChange): Promise<void> =>
    request<void>(parameterPath(name, '/tags'), { method: 'PUT', body: change }),

  listPublicServices: async (): Promise<string[]> =>
    (await request<{ services: string[] }>(`${API_ROOT}/public-parameters/services`)).services,

  listPublicParameters: async (service: string): Promise<ParameterSummary[]> =>
    (
      await request<{ parameters: ParameterSummary[] }>(
        `${API_ROOT}/public-parameters?service=${encodeURIComponent(service)}`,
      )
    ).parameters,

  getSettings: async (): Promise<ParameterStoreSettings> =>
    (await request<{ settings: ParameterStoreSettings }>(`${API_ROOT}/settings`)).settings,

  updateSettings: (changes: Partial<ParameterStoreSettings>): Promise<void> =>
    request<void>(`${API_ROOT}/settings`, { method: 'PUT', body: changes }),
};
