import {
  type Distribution,
  DeleteSubscriptionFilterCommand,
  type LogGroup,
  PutSubscriptionFilterCommand,
  type SubscriptionFilter as SdkSubscriptionFilter,
  paginateDescribeSubscriptionFilters,
} from '@aws-sdk/client-cloudwatch-logs';
import { AddPermissionCommand, RemovePermissionCommand } from '@aws-sdk/client-lambda';
import { lambdaStatementId } from '../../shared/lambda-permission.js';
import { createServiceRole, deletePlaygroundServiceRole } from '../../shared/service-role.js';
import { CloudwatchRequestError, alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import {
  type LogSettingsClients,
  bareLogGroupArn,
  describeLogGroup,
  toIsoTime,
} from './log-settings-clients.js';

const LOGS_PRINCIPAL = 'logs.amazonaws.com';
const STATEMENT_EXISTS_ERROR = 'ResourceConflictException';
const ROLE_EXISTS_ERROR = 'EntityAlreadyExistsException';
/**
 * The name a taken new role name is reported with, so the dialog puts it on the role field. IAM's
 * own error answers 409, which reads as a taken filter name; an unknown name keeps its 400.
 */
export const ROLE_NAME_TAKEN_ERROR = 'RoleNameTakenException';
const HTTP_BAD_REQUEST = 400;
/** Marks the roles this form makes, so a failed create can delete only those. */
export const SUBSCRIPTION_ROLE_DESCRIPTION =
  'Lets CloudWatch Logs send subscription filter events to a stream';
const SUBSCRIPTION_ROLE_POLICY = 'PlaygroundSubscriptionFilterPolicy';

export type DestinationType = 'Lambda' | 'Kinesis' | 'Firehose' | 'Other';

export interface SubscriptionFilter {
  name: string;
  logGroupName: string;
  filterPattern: string;
  destinationArn: string;
  destinationType: DestinationType;
  roleArn: string | null;
  distribution: string;
  applyOnTransformedLogs: boolean;
  creationTime: string | null;
}

export type RoleChoice = { roleArn: string } | { newRoleName: string };

export type SubscriptionDestination =
  | { type: 'lambda'; functionArn: string }
  | { type: 'kinesis' | 'firehose'; streamArn: string; role: RoleChoice };

export interface CreateSubscriptionFilterInput {
  name: string;
  filterPattern: string;
  destination: SubscriptionDestination;
  distribution?: Distribution;
  applyOnTransformedLogs?: boolean;
}

export function destinationTypeOf(destinationArn: string): DestinationType {
  const service = destinationArn.split(':')[2];
  if (service === 'lambda') return 'Lambda';
  if (service === 'kinesis') return 'Kinesis';
  if (service === 'firehose') return 'Firehose';
  return 'Other';
}

export function toSubscriptionFilter(filter: SdkSubscriptionFilter): SubscriptionFilter {
  const destinationArn = filter.destinationArn ?? '';
  return {
    name: filter.filterName ?? '',
    logGroupName: filter.logGroupName ?? '',
    filterPattern: filter.filterPattern ?? '',
    destinationArn,
    destinationType: destinationTypeOf(destinationArn),
    roleArn: filter.roleArn ?? null,
    distribution: filter.distribution ?? 'ByLogStream',
    applyOnTransformedLogs: filter.applyOnTransformedLogs ?? false,
    creationTime: toIsoTime(filter.creationTime),
  };
}

/** The actions a stream destination's role needs, as the console's role templates grant. */
function streamActions(type: 'kinesis' | 'firehose'): string[] {
  return type === 'kinesis'
    ? ['kinesis:PutRecord', 'kinesis:PutRecords']
    : ['firehose:PutRecord', 'firehose:PutRecordBatch'];
}

function isErrorNamed(error: unknown, name: string): boolean {
  return error instanceof Error && error.name === name;
}

/** One statement per log group and filter, so deleting the filter can remove its own. */
function invokeStatementId(logGroupName: string, filterName: string): string {
  return lambdaStatementId(`cloudwatch-logs-${logGroupName}-${filterName}`);
}

/** What a create made before the filter itself, undone when the filter is refused. */
interface CreatedHelpers {
  statement?: { functionArn: string; statementId: string };
  roleName?: string;
}

export function createSubscriptionFiltersService(clients: LogSettingsClients) {
  async function listSubscriptionFilters(logGroupName: string): Promise<SubscriptionFilter[]> {
    const filters: SubscriptionFilter[] = [];
    const pages = paginateDescribeSubscriptionFilters(
      { client: clients.logs(), stopOnSameToken: true },
      { logGroupName },
    );
    for await (const page of pages) {
      filters.push(...(page.subscriptionFilters ?? []).map(toSubscriptionFilter));
    }
    return filters;
  }

  /** The console's "Grant permission" step: CloudWatch Logs may invoke the function. */
  async function allowLogsToInvoke(
    functionArn: string,
    sourceArn: string,
    statementId: string,
  ): Promise<boolean> {
    try {
      await clients.lambda().send(
        new AddPermissionCommand({
          FunctionName: functionArn,
          StatementId: statementId,
          Action: 'lambda:InvokeFunction',
          Principal: LOGS_PRINCIPAL,
          SourceArn: sourceArn,
        }),
      );
      return true;
    } catch (error) {
      // A statement for this group and filter name already grants what is asked
      if (isErrorNamed(error, STATEMENT_EXISTS_ERROR)) return false;
      throw error;
    }
  }

  async function resolveRoleArn(
    destination: Extract<SubscriptionDestination, { streamArn: string }>,
    created: CreatedHelpers,
  ): Promise<string> {
    if ('roleArn' in destination.role) return destination.role.roleArn;
    const roleName = destination.role.newRoleName;
    try {
      const role = await createServiceRole(clients.iam(), {
        roleName,
        servicePrincipal: LOGS_PRINCIPAL,
        description: SUBSCRIPTION_ROLE_DESCRIPTION,
        policyName: SUBSCRIPTION_ROLE_POLICY,
        statements: [
          {
            Effect: 'Allow',
            Action: streamActions(destination.type),
            Resource: destination.streamArn,
          },
        ],
      });
      created.roleName = roleName;
      return role.arn;
    } catch (error) {
      // A taken name belongs to another role, which stays as it is
      if (isErrorNamed(error, ROLE_EXISTS_ERROR)) {
        throw new CloudwatchRequestError(
          ROLE_NAME_TAKEN_ERROR,
          `A role named ${roleName} already exists. Choose it as an existing role or enter another name.`,
          HTTP_BAD_REQUEST,
        );
      }
      // The role exists when only its policy failed
      created.roleName = roleName;
      throw error;
    }
  }

  async function undo(created: CreatedHelpers): Promise<void> {
    // Clean-up is best effort: the create's own error is the one to report
    if (created.statement) {
      await clients
        .lambda()
        .send(
          new RemovePermissionCommand({
            FunctionName: created.statement.functionArn,
            StatementId: created.statement.statementId,
          }),
        )
        .catch(() => undefined);
    }
    if (created.roleName) {
      await deletePlaygroundServiceRole(
        clients.iam(),
        created.roleName,
        SUBSCRIPTION_ROLE_DESCRIPTION,
      ).catch(() => undefined);
    }
  }

  /**
   * Puts the filter. A Lambda destination gets the invoke permission the service tests for, and
   * a stream destination can get a new role; both are removed again when the filter is refused.
   */
  async function putSubscriptionFilter(
    group: LogGroup,
    input: CreateSubscriptionFilterInput,
  ): Promise<SubscriptionFilter> {
    const logGroupName = group.logGroupName ?? '';
    const created: CreatedHelpers = {};
    try {
      let destinationArn: string;
      let roleArn: string | undefined;
      if (input.destination.type === 'lambda') {
        destinationArn = input.destination.functionArn;
        const statementId = invokeStatementId(logGroupName, input.name);
        const sourceArn = `${bareLogGroupArn(group)}:*`;
        if (await allowLogsToInvoke(destinationArn, sourceArn, statementId)) {
          created.statement = { functionArn: destinationArn, statementId };
        }
      } else {
        destinationArn = input.destination.streamArn;
        roleArn = await resolveRoleArn(input.destination, created);
      }
      await clients.logs().send(
        new PutSubscriptionFilterCommand({
          logGroupName,
          filterName: input.name,
          filterPattern: input.filterPattern,
          destinationArn,
          roleArn,
          distribution: input.distribution,
          applyOnTransformedLogs: input.applyOnTransformedLogs,
        }),
      );
    } catch (error) {
      await undo(created);
      throw error;
    }
    const filters = await listSubscriptionFilters(logGroupName);
    const filter = filters.find((candidate) => candidate.name === input.name);
    if (!filter) throw new Error(`The subscription filter ${input.name} was not saved.`);
    return filter;
  }

  /** PutSubscriptionFilter overwrites a filter of the same name, so creating checks first. */
  async function createSubscriptionFilter(
    logGroupName: string,
    input: CreateSubscriptionFilterInput,
  ): Promise<SubscriptionFilter> {
    const group = await describeLogGroup(clients.logs(), logGroupName);
    const existing = await listSubscriptionFilters(logGroupName);
    if (existing.some((filter) => filter.name === input.name)) {
      throw alreadyExistsError(`A subscription filter named ${input.name} already exists.`);
    }
    return putSubscriptionFilter(group, input);
  }

  /**
   * A put with the same name replaces the filter in place (its creation time stays), so editing
   * is a put of a filter that must exist. A permission or role made for the old destination is
   * left as it is, as the console does.
   */
  async function updateSubscriptionFilter(
    logGroupName: string,
    name: string,
    input: Omit<CreateSubscriptionFilterInput, 'name'>,
  ): Promise<SubscriptionFilter> {
    const group = await describeLogGroup(clients.logs(), logGroupName);
    const existing = await listSubscriptionFilters(logGroupName);
    if (!existing.some((filter) => filter.name === name)) {
      throw notFoundError(`The subscription filter ${name} does not exist.`);
    }
    return putSubscriptionFilter(group, { ...input, name });
  }

  /**
   * Deletes the filter and then the invoke statement Playground added for it. The statement ID
   * names this log group and filter, so no other filter relies on it; statements from anywhere
   * else stay. A filter edited from one function to another leaves the first one's statement, as
   * an edit does.
   */
  async function deleteSubscriptionFilter(logGroupName: string, name: string): Promise<void> {
    const filters = await listSubscriptionFilters(logGroupName);
    const filter = filters.find((candidate) => candidate.name === name);
    await clients
      .logs()
      .send(new DeleteSubscriptionFilterCommand({ logGroupName, filterName: name }));
    if (filter?.destinationType !== 'Lambda') return;
    await clients
      .lambda()
      .send(
        new RemovePermissionCommand({
          FunctionName: filter.destinationArn,
          StatementId: invokeStatementId(logGroupName, name),
        }),
      )
      // The filter is gone either way; a statement removed already or a deleted function is fine
      .catch(() => undefined);
  }

  return {
    listSubscriptionFilters,
    createSubscriptionFilter,
    updateSubscriptionFilter,
    deleteSubscriptionFilter,
  };
}

export type SubscriptionFiltersService = ReturnType<typeof createSubscriptionFiltersService>;
