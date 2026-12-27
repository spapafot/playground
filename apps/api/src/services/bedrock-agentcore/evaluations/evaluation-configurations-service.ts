import {
  type CloudWatchLogsInputConfig,
  CreateOnlineEvaluationConfigCommand,
  type DataSourceConfig,
  DeleteOnlineEvaluationConfigCommand,
  type Filter,
  type FilterOperator,
  type FilterValue,
  GetOnlineEvaluationConfigCommand,
  type GetOnlineEvaluationConfigResponse,
  ListOnlineEvaluationConfigsCommand,
  type OnlineEvaluationConfigSummary,
  type Rule,
  UpdateOnlineEvaluationConfigCommand,
} from '@aws-sdk/client-bedrock-agentcore-control';
import { assertLoadedState } from '../../shared/loaded-state.js';
import { readBack } from '../../shared/read-back.js';
import type { AgentCoreContext } from '../agentcore-context.js';
import { listOf, nonEmpty, toIsoString } from '../identity-memory/identity-memory-format.js';

export const FILTER_OPERATORS = [
  'Equals',
  'NotEquals',
  'Contains',
  'NotContains',
  'GreaterThan',
  'GreaterThanOrEqual',
  'LessThan',
  'LessThanOrEqual',
] as const satisfies readonly FilterOperator[];

export interface EvaluationConfigurationSummaryDto {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  isEnabled: boolean;
  failureReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface EvaluationFilter {
  key: string;
  operator: FilterOperator;
  value: string | number | boolean;
}

export interface EvaluationConfigurationDto extends EvaluationConfigurationSummaryDto {
  serviceNames: string[];
  logGroupNames: string[];
  logGroupNamePrefixes: string[];
  evaluatorIds: string[];
  samplingPercentage: number | null;
  sessionTimeoutMinutes: number | null;
  filters: EvaluationFilter[];
  roleArn: string | null;
  /** Where the service writes the results. */
  outputLogGroupName: string | null;
  /** Settings without a field of their own, by their SDK name. */
  otherSettings: string[];
}

/** A missing setting stays as it is. */
export interface EvaluationConfigurationChanges {
  description?: string;
  serviceNames?: string[];
  logGroupNames?: string[];
  logGroupNamePrefixes?: string[];
  evaluatorIds?: string[];
  samplingPercentage?: number;
  /** Null for the default of the service. */
  sessionTimeoutMinutes?: number | null;
  filters?: EvaluationFilter[];
  roleArn?: string;
  isEnabled?: boolean;
}

export interface CreateEvaluationConfigurationInput extends EvaluationConfigurationChanges {
  name: string;
}

export interface UpdateEvaluationConfigurationInput extends EvaluationConfigurationChanges {
  /** From the configuration that the page was opened with. Every save gives it a new date. */
  loaded?: { updatedAt: string | null };
}

function toFilterValue(value: EvaluationFilter['value']): FilterValue {
  if (typeof value === 'number') return { doubleValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  return { stringValue: value };
}

function fromFilterValue(value: FilterValue | undefined): EvaluationFilter['value'] {
  return value?.stringValue ?? value?.doubleValue ?? value?.booleanValue ?? '';
}

function toSummaryDto(config: OnlineEvaluationConfigSummary): EvaluationConfigurationSummaryDto {
  return {
    id: config.onlineEvaluationConfigId ?? '',
    arn: config.onlineEvaluationConfigArn ?? '',
    name: config.onlineEvaluationConfigName ?? '',
    description: config.description ?? null,
    status: config.status ?? null,
    isEnabled: config.executionStatus === 'ENABLED',
    failureReason: config.failureReason ?? null,
    createdAt: toIsoString(config.createdAt),
    updatedAt: toIsoString(config.updatedAt),
  };
}

function toDto(config: GetOnlineEvaluationConfigResponse): EvaluationConfigurationDto {
  const { rule, insights, clusteringConfig } = config;
  const source = config.dataSourceConfig?.cloudWatchLogs;
  return {
    ...toSummaryDto(config),
    serviceNames: listOf(source?.serviceNames),
    logGroupNames: listOf(source?.logGroupNames),
    logGroupNamePrefixes: listOf(source?.logGroupNamePrefixes),
    evaluatorIds: listOf(config.evaluators).map(({ evaluatorId }) => evaluatorId ?? ''),
    samplingPercentage: rule?.samplingConfig?.samplingPercentage ?? null,
    sessionTimeoutMinutes: rule?.sessionConfig?.sessionTimeoutMinutes ?? null,
    filters: listOf(rule?.filters).map(({ key, operator, value }) => ({
      key: key ?? '',
      operator: operator ?? 'Equals',
      value: fromFilterValue(value),
    })),
    roleArn: config.evaluationExecutionRoleArn ?? null,
    outputLogGroupName: config.outputConfig?.cloudWatchConfig?.logGroupName ?? null,
    otherSettings: [
      ...(listOf(insights).length > 0 ? ['insights'] : []),
      ...(clusteringConfig ? ['clusteringConfig'] : []),
    ],
  };
}

/** The rule and the data source are replaced as a whole, so both start from the stored ones. */
function toRule(
  stored: Rule | undefined,
  { samplingPercentage, sessionTimeoutMinutes, filters }: EvaluationConfigurationChanges,
): Rule | undefined {
  const changes = [samplingPercentage, sessionTimeoutMinutes, filters];
  if (changes.every((change) => change === undefined)) return undefined;
  const rule: Rule = {
    ...stored,
    samplingConfig:
      samplingPercentage === undefined ? stored?.samplingConfig : { samplingPercentage },
  };
  if (sessionTimeoutMinutes === null) delete rule.sessionConfig;
  else if (sessionTimeoutMinutes !== undefined) rule.sessionConfig = { sessionTimeoutMinutes };
  if (filters) {
    rule.filters = nonEmpty(
      filters.map(({ key, operator, value }): Filter => ({
        key,
        operator,
        value: toFilterValue(value),
      })),
    );
  }
  return rule;
}

function toDataSource(
  stored: DataSourceConfig | undefined,
  { serviceNames, logGroupNames, logGroupNamePrefixes }: EvaluationConfigurationChanges,
): DataSourceConfig | undefined {
  if (!serviceNames && !logGroupNames && !logGroupNamePrefixes) return undefined;
  const source: CloudWatchLogsInputConfig = {
    ...stored?.cloudWatchLogs,
    serviceNames: serviceNames ?? stored?.cloudWatchLogs?.serviceNames,
  };
  // Only one of the two may stay, so the one that is sent takes the place of both
  if (logGroupNames || logGroupNamePrefixes) {
    source.logGroupNames = nonEmpty(logGroupNames);
    source.logGroupNamePrefixes = nonEmpty(logGroupNamePrefixes);
  }
  return { cloudWatchLogs: source };
}

function toSettings(
  stored: GetOnlineEvaluationConfigResponse | undefined,
  changes: EvaluationConfigurationChanges,
) {
  return {
    description: changes.description,
    rule: toRule(stored?.rule, changes),
    dataSourceConfig: toDataSource(stored?.dataSourceConfig, changes),
    evaluators: changes.evaluatorIds?.map((evaluatorId) => ({ evaluatorId })),
    evaluationExecutionRoleArn: changes.roleArn,
  };
}

export async function listEvaluationConfigurations(
  context: AgentCoreContext,
): Promise<EvaluationConfigurationSummaryDto[]> {
  const configurations: EvaluationConfigurationSummaryDto[] = [];
  let nextToken: string | undefined;
  do {
    const response = await context
      .control()
      .send(new ListOnlineEvaluationConfigsCommand({ nextToken }));
    configurations.push(...listOf(response.onlineEvaluationConfigs).map(toSummaryDto));
    nextToken = response.nextToken;
  } while (nextToken);
  return configurations;
}

function readConfiguration(context: AgentCoreContext, id: string) {
  return context
    .control()
    .send(new GetOnlineEvaluationConfigCommand({ onlineEvaluationConfigId: id }));
}

export async function getEvaluationConfiguration(
  context: AgentCoreContext,
  id: string,
): Promise<EvaluationConfigurationDto> {
  return toDto(await readConfiguration(context, id));
}

export async function createEvaluationConfiguration(
  context: AgentCoreContext,
  input: CreateEvaluationConfigurationInput,
): Promise<EvaluationConfigurationDto> {
  const { onlineEvaluationConfigId = '' } = await context.control().send(
    new CreateOnlineEvaluationConfigCommand({
      ...toSettings(undefined, input),
      onlineEvaluationConfigName: input.name,
      enableOnCreate: input.isEnabled ?? true,
    }),
  );
  return readBack('The evaluation configuration was created', () =>
    getEvaluationConfiguration(context, onlineEvaluationConfigId),
  );
}

export async function updateEvaluationConfiguration(
  context: AgentCoreContext,
  id: string,
  { loaded, isEnabled, ...changes }: UpdateEvaluationConfigurationInput,
): Promise<EvaluationConfigurationDto> {
  const current = await readConfiguration(context, id);
  assertLoadedState(`Evaluation configuration ${current.onlineEvaluationConfigName}`, loaded, {
    updatedAt: toIsoString(current.updatedAt),
  });
  const executionStatus = isEnabled ? 'ENABLED' : 'DISABLED';
  await context.control().send(
    new UpdateOnlineEvaluationConfigCommand({
      ...toSettings(current, changes),
      onlineEvaluationConfigId: id,
      executionStatus: isEnabled === undefined ? undefined : executionStatus,
    }),
  );
  return readBack('The evaluation configuration was updated', () =>
    getEvaluationConfiguration(context, id),
  );
}

export async function deleteEvaluationConfiguration(
  context: AgentCoreContext,
  id: string,
): Promise<void> {
  await context
    .control()
    .send(new DeleteOnlineEvaluationConfigCommand({ onlineEvaluationConfigId: id }));
}
