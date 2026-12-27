import { request } from '../../../api/client';
import { BEDROCK_API_PATH } from '../bedrock-api';
import type { SaveTagsInput, Tags } from '../bedrock-types';
import type {
  CreateFlowAliasInput,
  CreateFlowInput,
  Flow,
  FlowAlias,
  FlowRun,
  FlowSummary,
  FlowVersion,
  FlowVersionSummary,
  UpdateFlowAliasInput,
  UpdateFlowInput,
} from './flow-types';

const FLOWS_PATH = `${BEDROCK_API_PATH}/flows`;

function flowPath(flowId: string): string {
  return `${FLOWS_PATH}/${encodeURIComponent(flowId)}`;
}

function versionPath(flowId: string, version: string): string {
  return `${flowPath(flowId)}/versions/${encodeURIComponent(version)}`;
}

function aliasPath(flowId: string, aliasId: string): string {
  return `${flowPath(flowId)}/aliases/${encodeURIComponent(aliasId)}`;
}

export const flowApi = {
  list: async (): Promise<FlowSummary[]> =>
    (await request<{ flows: FlowSummary[] }>(FLOWS_PATH)).flows,

  get: async (flowId: string): Promise<Flow> =>
    (await request<{ flow: Flow }>(flowPath(flowId))).flow,

  create: async (input: CreateFlowInput): Promise<FlowSummary> =>
    (await request<{ flow: FlowSummary }>(FLOWS_PATH, { method: 'POST', body: input })).flow,

  duplicate: async (flowId: string, name: string): Promise<FlowSummary> =>
    (
      await request<{ flow: FlowSummary }>(`${flowPath(flowId)}/duplicate`, {
        method: 'POST',
        body: { name },
      })
    ).flow,

  update: async (flowId: string, input: UpdateFlowInput): Promise<Flow> =>
    (await request<{ flow: Flow }>(flowPath(flowId), { method: 'PATCH', body: input })).flow,

  delete: (flowId: string): Promise<void> => request<void>(flowPath(flowId), { method: 'DELETE' }),

  run: async (flowId: string, input: unknown): Promise<FlowRun> =>
    (
      await request<{ run: FlowRun }>(`${flowPath(flowId)}/run`, {
        method: 'POST',
        body: { input },
      })
    ).run,

  listVersions: async (flowId: string): Promise<FlowVersionSummary[]> =>
    (await request<{ versions: FlowVersionSummary[] }>(`${flowPath(flowId)}/versions`)).versions,

  getVersion: async (flowId: string, version: string): Promise<FlowVersion> =>
    (await request<{ flow: FlowVersion }>(versionPath(flowId, version))).flow,

  publishVersion: async (flowId: string): Promise<FlowVersionSummary> =>
    (
      await request<{ version: FlowVersionSummary }>(`${flowPath(flowId)}/versions`, {
        method: 'POST',
      })
    ).version,

  deleteVersion: (flowId: string, version: string): Promise<void> =>
    request<void>(versionPath(flowId, version), { method: 'DELETE' }),

  listAliases: async (flowId: string): Promise<FlowAlias[]> =>
    (await request<{ aliases: FlowAlias[] }>(`${flowPath(flowId)}/aliases`)).aliases,

  createAlias: async (flowId: string, input: CreateFlowAliasInput): Promise<FlowAlias> =>
    (
      await request<{ alias: FlowAlias }>(`${flowPath(flowId)}/aliases`, {
        method: 'POST',
        body: input,
      })
    ).alias,

  updateAlias: async (
    flowId: string,
    aliasId: string,
    input: UpdateFlowAliasInput,
  ): Promise<FlowAlias> =>
    (
      await request<{ alias: FlowAlias }>(aliasPath(flowId, aliasId), {
        method: 'PATCH',
        body: input,
      })
    ).alias,

  deleteAlias: (flowId: string, aliasId: string): Promise<void> =>
    request<void>(aliasPath(flowId, aliasId), { method: 'DELETE' }),

  getTags: async (flowId: string): Promise<Tags> =>
    (await request<{ tags: Tags }>(`${flowPath(flowId)}/tags`)).tags,

  setTags: (flowId: string, input: SaveTagsInput): Promise<void> =>
    request<void>(`${flowPath(flowId)}/tags`, { method: 'PUT', body: input }),
};
