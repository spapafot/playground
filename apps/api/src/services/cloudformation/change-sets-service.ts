import {
  type Change,
  type ChangeSetSummary,
  type CloudFormationClient,
  CreateChangeSetCommand,
  DeleteChangeSetCommand,
  type DescribeChangeSetOutput,
  ExecuteChangeSetCommand,
  paginateDescribeChangeSet,
  paginateDescribeEvents,
  paginateListChangeSets,
  type ResourceChange,
  type ResourceChangeDetail,
  type Stack,
} from '@aws-sdk/client-cloudformation';
import {
  stackNotFoundError,
  staleChangeSetError,
  withMissingStack,
} from './cloudformation-errors.js';
import {
  findSecretResources,
  isSecretPath,
  joinSecretAttributes,
  MASKED_VALUE,
  maskedParameterKeys,
  maskResource,
  type SecretAttributes,
  secretAttributesOf,
  type SecretResources,
} from './no-echo.js';
import {
  isValidationEvent,
  type RollbackConfigurationDto,
  type StackParameterDto,
  toRollbackConfiguration,
  toTagMap,
  toTime,
  toValidationFailure,
  type ValidationFailureDto,
} from './stack-mappers.js';
import {
  assertLoadedStack,
  type LoadedStackState,
  type StackSettings,
  type StacksService,
  toAwsSettings,
} from './stacks-service.js';
import type { TemplatesService } from './templates-service.js';

const NEW_STACK_STATUS = 'REVIEW_IN_PROGRESS';
const DELETED_STACK_STATUS = 'DELETE_COMPLETE';
const FAILED = 'FAILED';
const UNFINISHED_STATUS = /_(?:PENDING|IN_PROGRESS)$/;
const NO_CHANGES_REASON = /didn't contain changes|no updates are to be performed/i;

export interface ChangeSetSummaryDto {
  id: string;
  name: string;
  status: string;
  statusReason: string | null;
  executionStatus: string | null;
  createdTime: string | null;
  description: string | null;
  /** Set for the change set of a nested stack, which only its root change set can execute. */
  rootChangeSetId: string | null;
}

/** An entry of Changes in camel case, as the console shows it under "JSON changes". */
export type ChangeDto = Record<string, unknown>;

export interface ChangeSetDto extends ChangeSetSummaryDto {
  stackId: string;
  stackName: string;
  parentChangeSetId: string | null;
  /** The template and the parameters are the ones that the stack has already. */
  isEmpty: boolean;
  disableRollback: boolean;
  includeNestedStacks: boolean;
  parameters: StackParameterDto[];
  tags: Record<string, string>;
  capabilities: string[];
  notificationArns: string[];
  rollbackConfiguration: RollbackConfigurationDto;
  /** Empty while CloudFormation still creates the change set. */
  changes: ChangeDto[];
  validationFailures: ValidationFailureDto[];
}

export interface CreateChangeSetInput extends StackSettings {
  name: string;
  description?: string | undefined;
  includeNestedStacks: boolean;
}

export interface ExecuteChangeSetInput {
  retainExceptOnCreate: boolean;
  clientRequestToken: string;
  loaded: LoadedStackState;
}

export interface CreatedChangeSetDto {
  id: string;
  stackId: string;
}

/** A change set of a stack that exists, or the first one of a stack that it will create. */
export type ChangeSetTarget =
  | {
      kind: 'existing';
      stackId: string;
      /** The state that the form was opened with, as its options come from there. */
      loaded: LoadedStackState;
    }
  | { kind: 'new'; stackName: string };

interface Secrets {
  resources: SecretResources;
  parameterKeys: string[];
}

interface ServiceDependencies {
  getClient: () => CloudFormationClient;
  stacks: Pick<StacksService, 'describeStack'>;
  templates: Pick<TemplatesService, 'getTemplate'>;
}

function toChangeSetSummary(changeSet: ChangeSetSummary): ChangeSetSummaryDto {
  return {
    id: changeSet.ChangeSetId ?? '',
    name: changeSet.ChangeSetName ?? '',
    status: changeSet.Status ?? '',
    statusReason: changeSet.StatusReason ?? null,
    executionStatus: changeSet.ExecutionStatus ?? null,
    createdTime: toTime(changeSet.CreationTime),
    description: changeSet.Description ?? null,
    rootChangeSetId: changeSet.RootChangeSetId ?? null,
  };
}

function toCamelCase(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toCamelCase);
  if (typeof value !== 'object' || value === null) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [
      `${key.charAt(0).toLowerCase()}${key.slice(1)}`,
      toCamelCase(entry),
    ]),
  );
}

function maskDetail(
  detail: ResourceChangeDetail,
  secrets: SecretAttributes,
  secretKeys: readonly string[],
): ResourceChangeDetail {
  const { Target: target } = detail;
  if (!target) return detail;
  const path = target.Path ?? [target.Attribute, target.Name].filter(Boolean).join('/');
  const isSecret =
    isSecretPath(path.startsWith('/') ? path : `/${path}`, secrets) ||
    secretKeys.includes(detail.CausingEntity ?? '');
  if (!isSecret) return detail;
  return {
    ...detail,
    Target: {
      ...target,
      BeforeValue: target.BeforeValue === undefined ? undefined : MASKED_VALUE,
      AfterValue: target.AfterValue === undefined ? undefined : MASKED_VALUE,
    },
  };
}

function maskChange(change: Change, sides: readonly Secrets[]): Change {
  const { ResourceChange: resource } = change;
  if (!resource) return change;
  const secrets = joinSecretAttributes(
    ...sides.map(({ resources }) =>
      secretAttributesOf(resources, resource.LogicalResourceId ?? ''),
    ),
  );
  const secretKeys = sides.flatMap(({ parameterKeys }) => parameterKeys);
  const masked: ResourceChange = {
    ...resource,
    Details: resource.Details?.map((detail) => maskDetail(detail, secrets, secretKeys)),
    BeforeContext: maskResource(resource.BeforeContext, secrets),
    AfterContext: maskResource(resource.AfterContext, secrets),
  };
  return { ...change, ResourceChange: masked };
}

export function createChangeSetsService({ getClient, stacks, templates }: ServiceDependencies) {
  async function describeChangeSet(
    stackId: string,
    changeSetId: string,
  ): Promise<DescribeChangeSetOutput & { changes: Change[] }> {
    return withMissingStack(async () => {
      const changes: Change[] = [];
      let first: DescribeChangeSetOutput | undefined;
      for await (const page of paginateDescribeChangeSet(
        { client: getClient() },
        { StackName: stackId, ChangeSetName: changeSetId, IncludePropertyValues: true },
      )) {
        first ??= page;
        changes.push(...(page.Changes ?? []));
      }
      return { ...first, changes };
    });
  }

  /** The template that says where the values of the NoEcho parameters go. None without them. */
  async function readSecrets(
    parameterKeys: string[],
    owner: { stackId: string; changeSetId?: string },
  ): Promise<Secrets[]> {
    if (parameterKeys.length === 0) return [];
    // "Processed" has the resources that a transform makes
    const { body } = await templates.getTemplate(owner, 'Processed');
    return [{ resources: findSecretResources(body, parameterKeys), parameterKeys }];
  }

  async function listValidationFailures(changeSetId: string): Promise<ValidationFailureDto[]> {
    const failures: ValidationFailureDto[] = [];
    for await (const page of paginateDescribeEvents(
      { client: getClient() },
      { ChangeSetName: changeSetId },
    )) {
      failures.push(
        ...(page.OperationEvents ?? []).filter(isValidationEvent).map(toValidationFailure),
      );
    }
    return failures;
  }

  async function listChangeSets(stackId: string): Promise<ChangeSetSummaryDto[]> {
    return withMissingStack(async () => {
      const changeSets: ChangeSetSummaryDto[] = [];
      for await (const page of paginateListChangeSets(
        { client: getClient() },
        { StackName: stackId },
      )) {
        changeSets.push(...(page.Summaries ?? []).map(toChangeSetSummary));
      }
      return changeSets;
    });
  }

  async function maskChanges(
    stackId: string,
    changeSetId: string,
    changeSet: DescribeChangeSetOutput & { changes: Change[] },
  ): Promise<Change[]> {
    // The template that says what to mask can be read only once the change set is ready
    if (changeSet.changes.length === 0 || UNFINISHED_STATUS.test(changeSet.Status ?? '')) return [];
    const stack = await stacks.describeStack(stackId);
    const sides = await Promise.all([
      // A stack that a change set is about to create has no template yet
      readSecrets(
        stack.StackStatus === NEW_STACK_STATUS ? [] : maskedParameterKeys(stack.Parameters),
        { stackId },
      ),
      readSecrets(maskedParameterKeys(changeSet.Parameters), { stackId, changeSetId }),
    ]);
    return changeSet.changes.map((change) => maskChange(change, sides.flat()));
  }

  async function getChangeSet(stackId: string, changeSetId: string): Promise<ChangeSetDto> {
    const changeSet = await describeChangeSet(stackId, changeSetId);
    const id = changeSet.ChangeSetId ?? changeSetId;
    const isEmpty =
      changeSet.Status === FAILED && NO_CHANGES_REASON.test(changeSet.StatusReason ?? '');
    const [changes, validationFailures] = await Promise.all([
      maskChanges(stackId, id, changeSet),
      changeSet.Status === FAILED && !isEmpty ? listValidationFailures(id) : [],
    ]);
    return {
      ...toChangeSetSummary(changeSet),
      stackId: changeSet.StackId ?? stackId,
      stackName: changeSet.StackName ?? '',
      parentChangeSetId: changeSet.ParentChangeSetId ?? null,
      isEmpty,
      disableRollback: changeSet.DeploymentConfig?.DisableRollback ?? false,
      includeNestedStacks: changeSet.IncludeNestedStacks ?? false,
      parameters: (changeSet.Parameters ?? []).map((parameter) => ({
        key: parameter.ParameterKey ?? '',
        value: parameter.ParameterValue ?? null,
        resolvedValue: parameter.ResolvedValue ?? null,
      })),
      tags: toTagMap(changeSet.Tags),
      capabilities: changeSet.Capabilities ?? [],
      notificationArns: changeSet.NotificationARNs ?? [],
      rollbackConfiguration: toRollbackConfiguration(changeSet.RollbackConfiguration),
      changes: changes.map((change) => toCamelCase(change) as ChangeDto),
      validationFailures,
    };
  }

  /**
   * The emulator builds the names of new resources, and of those that others refer to, from what
   * the request calls the stack. With the ID they are not valid, so the change set fails. The name
   * of a deleted stack can belong to another one by now.
   */
  async function readStackName(stackId: string, loaded: LoadedStackState): Promise<string> {
    const stack = await stacks.describeStack(stackId);
    if (stack.StackStatus === DELETED_STACK_STATUS) {
      throw stackNotFoundError(`The stack ${stack.StackName} was deleted.`);
    }
    assertLoadedStack(stack, loaded);
    return stack.StackName ?? stackId;
  }

  async function createChangeSet(
    target: ChangeSetTarget,
    input: CreateChangeSetInput,
  ): Promise<CreatedChangeSetDto> {
    const stackName =
      target.kind === 'new' ? target.stackName : await readStackName(target.stackId, target.loaded);
    const response = await withMissingStack(() =>
      getClient().send(
        new CreateChangeSetCommand({
          ...toAwsSettings(input),
          StackName: stackName,
          ChangeSetType: target.kind === 'new' ? 'CREATE' : 'UPDATE',
          ChangeSetName: input.name,
          Description: input.description,
          IncludeNestedStacks: input.includeNestedStacks,
          DeploymentConfig: { DisableRollback: input.disableRollback },
          ClientToken: input.clientRequestToken,
        }),
      ),
    );
    return { id: response.Id ?? '', stackId: response.StackId ?? '' };
  }

  /**
   * CloudFormation makes a change set out of date when the stack is updated in another way. The
   * emulator still executes it and undoes that update, so the times are compared here.
   */
  function assertCurrentChangeSet(stack: Stack, changeSet: ChangeSetSummary): void {
    const updatedTime = stack.LastUpdatedTime?.getTime() ?? 0;
    const createdTime = changeSet.CreationTime?.getTime() ?? Number.POSITIVE_INFINITY;
    if (updatedTime > createdTime) throw staleChangeSetError(changeSet.ChangeSetName ?? '');
  }

  async function executeChangeSet(
    stackId: string,
    changeSetId: string,
    input: ExecuteChangeSetInput,
  ): Promise<void> {
    const [stack, changeSet] = await Promise.all([
      stacks.describeStack(stackId),
      describeChangeSet(stackId, changeSetId),
    ]);
    assertCurrentChangeSet(stack, changeSet);
    assertLoadedStack(stack, input.loaded);
    await getClient().send(
      new ExecuteChangeSetCommand({
        StackName: stackId,
        ChangeSetName: changeSetId,
        RetainExceptOnCreate: input.retainExceptOnCreate,
        ClientRequestToken: input.clientRequestToken,
      }),
    );
  }

  async function deleteChangeSet(stackId: string, changeSetId: string): Promise<void> {
    await withMissingStack(() =>
      getClient().send(
        new DeleteChangeSetCommand({ StackName: stackId, ChangeSetName: changeSetId }),
      ),
    );
  }

  return { createChangeSet, deleteChangeSet, executeChangeSet, getChangeSet, listChangeSets };
}

export type ChangeSetsService = ReturnType<typeof createChangeSetsService>;
