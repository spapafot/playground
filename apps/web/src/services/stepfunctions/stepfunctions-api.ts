import { request } from '../../api/client';
import type { MetricTimeWindow } from '../../components/metric-time-range';
import type { MetricSeries } from '../../components/MetricChart';
import type {
  Alias,
  CreateAliasInput,
  CreateStateMachineInput,
  DefinitionValidation,
  EventPage,
  ExecutionCounts,
  ExecutionDetail,
  ExecutionPage,
  ExecutionStateMachine,
  RolePermission,
  RoleUsage,
  StartedExecution,
  StartExecutionInput,
  StateMachineDetail,
  StateMachineSummary,
  StateMachineType,
  StopExecutionInput,
  SyncExecution,
  TagsInput,
  UpdateAliasInput,
  UpdateStateMachineInput,
  Version,
  VersionDetail,
} from './stepfunctions-types';

const ROOT = '/stepfunctions';
const STATE_MACHINES_PATH = `${ROOT}/state-machines`;

export interface ExecutionsFilter {
  status?: string;
  /** A version number or an alias. */
  qualifier?: string;
}

function machinePath(name: string, ...rest: string[]): string {
  return [STATE_MACHINES_PATH, ...[name, ...rest].map(encodeURIComponent)].join('/');
}

/** The query of a URL, without the values that are not set. */
function queryText(values: Record<string, string | undefined>): string {
  const entries = Object.entries(values).filter(
    (entry): entry is [string, string] => entry[1] !== undefined,
  );
  return entries.length > 0 ? `?${new URLSearchParams(entries).toString()}` : '';
}

export const stepFunctionsApi = {
  listStateMachines: async (): Promise<StateMachineSummary[]> =>
    (await request<{ stateMachines: StateMachineSummary[] }>(STATE_MACHINES_PATH)).stateMachines,

  listStateMachinesOfFunction: async (functionName: string): Promise<StateMachineSummary[]> =>
    (
      await request<{ stateMachines: StateMachineSummary[] }>(
        `${STATE_MACHINES_PATH}?functionName=${encodeURIComponent(functionName)}`,
      )
    ).stateMachines,

  countExecutions: async (): Promise<ExecutionCounts> =>
    (await request<{ counts: ExecutionCounts }>(`${ROOT}/execution-counts`)).counts,

  getStateMachine: async (name: string): Promise<StateMachineDetail> =>
    (await request<{ stateMachine: StateMachineDetail }>(machinePath(name))).stateMachine,

  createStateMachine: async (input: CreateStateMachineInput): Promise<StartedExecution> =>
    (
      await request<{ stateMachine: { name: string; arn: string } }>(STATE_MACHINES_PATH, {
        method: 'POST',
        body: input,
      })
    ).stateMachine,

  updateStateMachine: (name: string, input: UpdateStateMachineInput): Promise<void> =>
    request<void>(machinePath(name), { method: 'PATCH', body: input }),

  deleteStateMachine: (name: string): Promise<void> =>
    request<void>(machinePath(name), { method: 'DELETE' }),

  setTags: (name: string, input: TagsInput): Promise<void> =>
    request<void>(machinePath(name, 'tags'), { method: 'PUT', body: input }),

  checkDefinition: async (
    definition: string,
    type: StateMachineType,
    signal?: AbortSignal,
  ): Promise<DefinitionValidation> =>
    (
      await request<{ validation: DefinitionValidation }>(`${ROOT}/definition-checks`, {
        method: 'POST',
        body: { definition, type },
        signal,
      })
    ).validation,

  previewRolePermissions: async (usage: RoleUsage): Promise<RolePermission[]> =>
    (
      await request<{ permissions: RolePermission[] }>(`${ROOT}/role-permissions`, {
        method: 'POST',
        body: usage,
      })
    ).permissions,

  listLogGroupNames: async (): Promise<string[]> =>
    (await request<{ logGroups: string[] }>(`${ROOT}/log-groups`)).logGroups,

  getMetrics: async (name: string, window: MetricTimeWindow): Promise<MetricSeries[]> => {
    const query = queryText({
      startTime: String(window.startTime.getTime()),
      endTime: String(window.endTime.getTime()),
      period: String(window.period),
    });
    return (await request<{ metrics: MetricSeries[] }>(`${machinePath(name, 'metrics')}${query}`))
      .metrics;
  },

  listVersions: async (name: string): Promise<Version[]> =>
    (await request<{ versions: Version[] }>(machinePath(name, 'versions'))).versions,

  getVersion: async (name: string, version: string): Promise<VersionDetail> =>
    (await request<{ version: VersionDetail }>(machinePath(name, 'versions', version))).version,

  publishVersion: async (
    name: string,
    description: string,
  ): Promise<Pick<Version, 'version' | 'arn' | 'createdAt'>> =>
    (
      await request<{ version: Pick<Version, 'version' | 'arn' | 'createdAt'> }>(
        machinePath(name, 'versions'),
        { method: 'POST', body: { description } },
      )
    ).version,

  deleteVersion: (name: string, version: string): Promise<void> =>
    request<void>(machinePath(name, 'versions', version), { method: 'DELETE' }),

  listAliases: async (name: string): Promise<Alias[]> =>
    (await request<{ aliases: Alias[] }>(machinePath(name, 'aliases'))).aliases,

  getAlias: async (name: string, aliasName: string): Promise<Alias> =>
    (await request<{ alias: Alias }>(machinePath(name, 'aliases', aliasName))).alias,

  createAlias: (name: string, input: CreateAliasInput): Promise<unknown> =>
    request<unknown>(machinePath(name, 'aliases'), { method: 'POST', body: input }),

  updateAlias: (name: string, aliasName: string, input: UpdateAliasInput): Promise<void> =>
    request<void>(machinePath(name, 'aliases', aliasName), { method: 'PATCH', body: input }),

  deleteAlias: (name: string, aliasName: string): Promise<void> =>
    request<void>(machinePath(name, 'aliases', aliasName), { method: 'DELETE' }),

  listExecutions: (
    name: string,
    filter: ExecutionsFilter,
    nextToken?: string,
  ): Promise<ExecutionPage> =>
    request<ExecutionPage>(
      `${machinePath(name, 'executions')}${queryText({ ...filter, nextToken })}`,
    ),

  startExecution: async (name: string, input: StartExecutionInput): Promise<StartedExecution> =>
    (
      await request<{ execution: StartedExecution }>(machinePath(name, 'executions'), {
        method: 'POST',
        body: input,
      })
    ).execution,

  startSyncExecution: async (name: string, input: StartExecutionInput): Promise<SyncExecution> =>
    (
      await request<{ execution: SyncExecution }>(machinePath(name, 'sync-executions'), {
        method: 'POST',
        body: input,
      })
    ).execution,

  getExecution: async (name: string, executionName: string): Promise<ExecutionDetail> =>
    (await request<{ execution: ExecutionDetail }>(machinePath(name, 'executions', executionName)))
      .execution,

  getExecutionStateMachine: async (
    name: string,
    executionName: string,
  ): Promise<ExecutionStateMachine> =>
    (
      await request<{ stateMachine: ExecutionStateMachine }>(
        machinePath(name, 'executions', executionName, 'state-machine'),
      )
    ).stateMachine,

  listEvents: (name: string, executionName: string, nextToken?: string): Promise<EventPage> =>
    request<EventPage>(
      `${machinePath(name, 'executions', executionName, 'events')}${queryText({ nextToken })}`,
    ),

  stopExecution: (name: string, executionName: string, input: StopExecutionInput): Promise<void> =>
    request<void>(machinePath(name, 'executions', executionName, 'stop'), {
      method: 'POST',
      body: input,
    }),

  redriveExecution: (name: string, executionName: string): Promise<void> =>
    request<void>(machinePath(name, 'executions', executionName, 'redrive'), { method: 'POST' }),
};
