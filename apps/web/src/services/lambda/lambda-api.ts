import { request } from '../../api/client';
import type { MetricSeries } from '../../components/MetricChart';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type {
  ExpensiveInvocation,
  FailedInvocation,
  AddPermissionInput,
  CreateAliasInput,
  CreateEventSourceMappingInput,
  CreateFunctionInput,
  DeployCodeInput,
  EventSourceMapping,
  FunctionAlias,
  FunctionCode,
  FunctionConfiguration,
  FunctionDetail,
  FunctionPolicy,
  FunctionSummary,
  FunctionUrlConfig,
  FunctionUrlInput,
  FunctionUrlUpdate,
  InvocationResult,
  InvokeInput,
  PermissionFields,
  PolicyStatement,
  RecentInvocation,
  RoleOption,
  UpdateAliasInput,
  UpdateConfigurationInput,
  UpdateEventSourceMappingInput,
} from './lambda-types';

const LAMBDA_API_PATH = '/lambda';

function windowQuery(window: MetricTimeWindow, version?: string): string {
  return new URLSearchParams({
    startTime: String(window.startTime.getTime()),
    endTime: String(window.endTime.getTime()),
    ...(version ? { version } : {}),
  }).toString();
}

export function functionApiPath(functionName: string): string {
  return `${LAMBDA_API_PATH}/functions/${encodeURIComponent(functionName)}`;
}

export function qualifierQuery(qualifier: string | undefined): string {
  return qualifier ? `?qualifier=${encodeURIComponent(qualifier)}` : '';
}

function statementApiPath(functionName: string, statementId: string): string {
  return `${functionApiPath(functionName)}/policy/statements/${encodeURIComponent(statementId)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isRoleOption(value: unknown): value is RoleOption {
  return isRecord(value) && typeof value.roleName === 'string' && typeof value.arn === 'string';
}

export const lambdaApi = {
  listFunctions: async (): Promise<FunctionSummary[]> => {
    const body = await request<{ functions: FunctionSummary[] }>(`${LAMBDA_API_PATH}/functions`);
    return body.functions;
  },

  getFunction: async (functionName: string, qualifier?: string): Promise<FunctionDetail> => {
    const body = await request<{ function: FunctionDetail }>(
      `${functionApiPath(functionName)}${qualifierQuery(qualifier)}`,
    );
    return body.function;
  },

  createFunction: async (input: CreateFunctionInput): Promise<FunctionDetail> => {
    const body = await request<{ function: FunctionDetail }>(`${LAMBDA_API_PATH}/functions`, {
      method: 'POST',
      body: input,
    });
    return body.function;
  },

  deleteFunction: (functionName: string): Promise<void> =>
    request<void>(functionApiPath(functionName), { method: 'DELETE' }),

  getCode: async (functionName: string, qualifier?: string): Promise<FunctionCode> => {
    const body = await request<{ code: FunctionCode }>(
      `${functionApiPath(functionName)}/code${qualifierQuery(qualifier)}`,
    );
    return body.code;
  },

  /** Writes the changed files into the deployed package and waits until Lambda has it. */
  deployCode: async (functionName: string, changes: DeployCodeInput): Promise<FunctionDetail> => {
    const body = await request<{ function: FunctionDetail }>(
      `${functionApiPath(functionName)}/code`,
      { method: 'PUT', body: changes },
    );
    return body.function;
  },

  updateConfiguration: async (
    functionName: string,
    input: UpdateConfigurationInput,
  ): Promise<FunctionDetail> => {
    const body = await request<{ function: FunctionDetail }>(
      `${functionApiPath(functionName)}/configuration`,
      { method: 'PATCH', body: input },
    );
    return body.function;
  },

  invoke: async (functionName: string, input: InvokeInput): Promise<InvocationResult> => {
    const body = await request<{ result: InvocationResult }>(
      `${functionApiPath(functionName)}/invoke`,
      { method: 'POST', body: input },
    );
    return body.result;
  },

  getPolicy: async (functionName: string, qualifier?: string): Promise<FunctionPolicy> => {
    const body = await request<{ policy: FunctionPolicy }>(
      `${functionApiPath(functionName)}/policy${qualifierQuery(qualifier)}`,
    );
    return body.policy;
  },

  addPolicyStatement: async (
    functionName: string,
    input: AddPermissionInput,
    qualifier?: string,
  ): Promise<PolicyStatement> => {
    const body = await request<{ statement: PolicyStatement }>(
      `${functionApiPath(functionName)}/policy/statements${qualifierQuery(qualifier)}`,
      { method: 'POST', body: input },
    );
    return body.statement;
  },

  /** Lambda cannot change a statement; the API removes it and adds it again under its ID. */
  replacePolicyStatement: async (
    functionName: string,
    statementId: string,
    fields: PermissionFields,
    qualifier?: string,
  ): Promise<PolicyStatement> => {
    const body = await request<{ statement: PolicyStatement }>(
      `${statementApiPath(functionName, statementId)}${qualifierQuery(qualifier)}`,
      { method: 'PUT', body: fields },
    );
    return body.statement;
  },

  removePolicyStatement: (
    functionName: string,
    statementId: string,
    qualifier?: string,
  ): Promise<void> =>
    request<void>(`${statementApiPath(functionName, statementId)}${qualifierQuery(qualifier)}`, {
      method: 'DELETE',
    }),

  listEventSourceMappings: async (
    functionName: string,
    qualifier?: string,
  ): Promise<EventSourceMapping[]> => {
    const body = await request<{ eventSourceMappings: EventSourceMapping[] }>(
      `${functionApiPath(functionName)}/event-source-mappings${qualifierQuery(qualifier)}`,
    );
    return body.eventSourceMappings;
  },

  createEventSourceMapping: async (
    functionName: string,
    input: CreateEventSourceMappingInput,
    qualifier?: string,
  ): Promise<EventSourceMapping> => {
    const body = await request<{ eventSourceMapping: EventSourceMapping }>(
      `${functionApiPath(functionName)}/event-source-mappings${qualifierQuery(qualifier)}`,
      { method: 'POST', body: input },
    );
    return body.eventSourceMapping;
  },

  updateEventSourceMapping: async (
    uuid: string,
    input: UpdateEventSourceMappingInput,
  ): Promise<EventSourceMapping> => {
    const body = await request<{ eventSourceMapping: EventSourceMapping }>(
      `${LAMBDA_API_PATH}/event-source-mappings/${encodeURIComponent(uuid)}`,
      { method: 'PATCH', body: input },
    );
    return body.eventSourceMapping;
  },

  deleteEventSourceMapping: (uuid: string): Promise<void> =>
    request<void>(`${LAMBDA_API_PATH}/event-source-mappings/${encodeURIComponent(uuid)}`, {
      method: 'DELETE',
    }),

  listVersions: async (functionName: string): Promise<FunctionConfiguration[]> => {
    const body = await request<{ versions: FunctionConfiguration[] }>(
      `${functionApiPath(functionName)}/versions`,
    );
    return body.versions;
  },

  publishVersion: async (
    functionName: string,
    description: string,
  ): Promise<FunctionConfiguration> => {
    const body = await request<{ version: FunctionConfiguration }>(
      `${functionApiPath(functionName)}/versions`,
      { method: 'POST', body: { description: description || undefined } },
    );
    return body.version;
  },

  deleteVersion: (functionName: string, version: string): Promise<void> =>
    request<void>(`${functionApiPath(functionName)}/versions/${encodeURIComponent(version)}`, {
      method: 'DELETE',
    }),

  listAliases: async (functionName: string): Promise<FunctionAlias[]> => {
    const body = await request<{ aliases: FunctionAlias[] }>(
      `${functionApiPath(functionName)}/aliases`,
    );
    return body.aliases;
  },

  getAlias: async (functionName: string, aliasName: string): Promise<FunctionAlias> => {
    const body = await request<{ alias: FunctionAlias }>(
      `${functionApiPath(functionName)}/aliases/${encodeURIComponent(aliasName)}`,
    );
    return body.alias;
  },

  createAlias: async (functionName: string, input: CreateAliasInput): Promise<FunctionAlias> => {
    const body = await request<{ alias: FunctionAlias }>(
      `${functionApiPath(functionName)}/aliases`,
      { method: 'POST', body: input },
    );
    return body.alias;
  },

  updateAlias: async (
    functionName: string,
    aliasName: string,
    input: UpdateAliasInput,
  ): Promise<FunctionAlias> => {
    const body = await request<{ alias: FunctionAlias }>(
      `${functionApiPath(functionName)}/aliases/${encodeURIComponent(aliasName)}`,
      { method: 'PATCH', body: input },
    );
    return body.alias;
  },

  deleteAlias: (functionName: string, aliasName: string): Promise<void> =>
    request<void>(`${functionApiPath(functionName)}/aliases/${encodeURIComponent(aliasName)}`, {
      method: 'DELETE',
    }),

  getFunctionUrl: async (functionName: string): Promise<FunctionUrlConfig | null> => {
    const body = await request<{ functionUrl: FunctionUrlConfig | null }>(
      `${functionApiPath(functionName)}/url`,
    );
    return body.functionUrl;
  },

  createFunctionUrl: async (
    functionName: string,
    input: FunctionUrlInput,
  ): Promise<FunctionUrlConfig> => {
    const body = await request<{ functionUrl: FunctionUrlConfig }>(
      `${functionApiPath(functionName)}/url`,
      { method: 'PUT', body: input },
    );
    return body.functionUrl;
  },

  updateFunctionUrl: async (
    functionName: string,
    input: FunctionUrlUpdate,
  ): Promise<FunctionUrlConfig> => {
    const body = await request<{ functionUrl: FunctionUrlConfig }>(
      `${functionApiPath(functionName)}/url`,
      { method: 'PATCH', body: input },
    );
    return body.functionUrl;
  },

  deleteFunctionUrl: (functionName: string): Promise<void> =>
    request<void>(`${functionApiPath(functionName)}/url`, { method: 'DELETE' }),

  /** With a version, only the invocations of that published version. */
  listRecentInvocations: async (
    functionName: string,
    version?: string,
  ): Promise<RecentInvocation[]> => {
    const query = version ? `?${new URLSearchParams({ version }).toString()}` : '';
    const body = await request<{ invocations: RecentInvocation[] }>(
      `${functionApiPath(functionName)}/invocations${query}`,
    );
    return body.invocations;
  },

  getMetrics: async (
    functionName: string,
    window: MetricTimeWindow,
    resource?: string,
  ): Promise<MetricSeries[]> => {
    const query = new URLSearchParams({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
      ...(resource ? { resource } : {}),
    });
    const body = await request<{ metrics: MetricSeries[] }>(
      `${functionApiPath(functionName)}/metrics?${query.toString()}`,
    );
    return body.metrics;
  },

  listExpensiveInvocations: async (
    functionName: string,
    window: MetricTimeWindow,
    version?: string,
  ): Promise<ExpensiveInvocation[]> => {
    const body = await request<{ invocations: ExpensiveInvocation[] }>(
      `${functionApiPath(functionName)}/expensive-invocations?${windowQuery(window, version)}`,
    );
    return body.invocations;
  },

  listFailedInvocations: async (
    functionName: string,
    window: MetricTimeWindow,
    version?: string,
  ): Promise<FailedInvocation[]> => {
    const body = await request<{ invocations: FailedInvocation[] }>(
      `${functionApiPath(functionName)}/failed-invocations?${windowQuery(window, version)}`,
    );
    return body.invocations;
  },

  /**
   * The IAM module is built separately, so its answer is checked instead of trusted; a shape
   * the picker cannot read counts as a failure and the form falls back to a role ARN input.
   */
  listRoles: async (): Promise<RoleOption[]> => {
    const body = await request<unknown>('/iam/roles');
    const roles = isRecord(body) ? body.roles : undefined;
    if (!Array.isArray(roles) || !roles.every(isRoleOption)) {
      throw new Error('The IAM role list has an unexpected shape.');
    }
    return roles.map((role) => ({ roleName: role.roleName, arn: role.arn }));
  },
};
