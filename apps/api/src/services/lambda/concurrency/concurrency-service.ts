import {
  DeleteFunctionConcurrencyCommand,
  DeleteProvisionedConcurrencyConfigCommand,
  GetAccountSettingsCommand,
  GetFunctionConcurrencyCommand,
  GetFunctionRecursionConfigCommand,
  type ProvisionedConcurrencyConfigListItem,
  PutFunctionConcurrencyCommand,
  PutFunctionRecursionConfigCommand,
  PutProvisionedConcurrencyConfigCommand,
  type RecursiveLoop,
  paginateListProvisionedConcurrencyConfigs,
} from '@aws-sdk/client-lambda';
import { normalizeLambdaDate, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

const ARN_SEPARATOR = ':';
/** arn:aws:lambda:<region>:<account>:function:<name>:<qualifier> */
const QUALIFIER_ARN_INDEX = 7;

export interface ProvisionedConcurrency {
  /** The version number or alias name that keeps environments ready. */
  qualifier: string;
  requested: number;
  available: number;
  allocated: number;
  /** "IN_PROGRESS", "READY" or "FAILED". */
  status: string;
  statusReason: string | null;
  lastModified: string | null;
}

export interface FunctionConcurrency {
  /** Null when the function uses the account's unreserved concurrency. */
  reserved: number | null;
  /** What is left of the account limit for functions without reserved concurrency. */
  unreservedAccount: number;
  accountLimit: number;
  recursiveLoop: RecursiveLoop;
  provisioned: ProvisionedConcurrency[];
}

export function toProvisionedConcurrency(
  item: ProvisionedConcurrencyConfigListItem,
): ProvisionedConcurrency {
  return {
    qualifier: item.FunctionArn?.split(ARN_SEPARATOR)[QUALIFIER_ARN_INDEX] ?? '',
    requested: item.RequestedProvisionedConcurrentExecutions ?? 0,
    available: item.AvailableProvisionedConcurrentExecutions ?? 0,
    allocated: item.AllocatedProvisionedConcurrentExecutions ?? 0,
    status: item.Status ?? '',
    statusReason: item.StatusReason ?? null,
    lastModified: normalizeLambdaDate(item.LastModified),
  };
}

async function listProvisionedConcurrency(
  context: LambdaContext,
  functionName: string,
): Promise<ProvisionedConcurrency[]> {
  const configs: ProvisionedConcurrency[] = [];
  const pages = paginateListProvisionedConcurrencyConfigs(
    { client: context.lambda() },
    { FunctionName: functionName },
  );
  for await (const page of pages) {
    configs.push(...(page.ProvisionedConcurrencyConfigs ?? []).map(toProvisionedConcurrency));
  }
  return configs;
}

/** Everything the "Concurrency and recursion detection" section shows. */
export async function getConcurrency(
  context: LambdaContext,
  functionName: string,
): Promise<FunctionConcurrency> {
  const lambda = context.lambda();
  // First, so a missing function answers 404 before the account settings are read
  const concurrency = await lambda.send(
    new GetFunctionConcurrencyCommand({ FunctionName: functionName }),
  );
  const [recursion, account, provisioned] = await Promise.all([
    lambda.send(new GetFunctionRecursionConfigCommand({ FunctionName: functionName })),
    lambda.send(new GetAccountSettingsCommand({})),
    listProvisionedConcurrency(context, functionName),
  ]);
  return {
    reserved: concurrency.ReservedConcurrentExecutions ?? null,
    unreservedAccount: account.AccountLimit?.UnreservedConcurrentExecutions ?? 0,
    accountLimit: account.AccountLimit?.ConcurrentExecutions ?? 0,
    recursiveLoop: recursion.RecursiveLoop ?? 'Terminate',
    provisioned,
  };
}

/** Null gives the function back to the account's unreserved concurrency; 0 throttles it. */
export async function setReservedConcurrency(
  context: LambdaContext,
  functionName: string,
  reserved: number | null,
): Promise<void> {
  const lambda = context.lambda();
  if (reserved === null) {
    await lambda.send(new DeleteFunctionConcurrencyCommand({ FunctionName: functionName }));
    return;
  }
  await lambda.send(
    new PutFunctionConcurrencyCommand({
      FunctionName: functionName,
      ReservedConcurrentExecutions: reserved,
    }),
  );
}

export async function setRecursiveLoop(
  context: LambdaContext,
  functionName: string,
  recursiveLoop: RecursiveLoop,
): Promise<void> {
  await context.lambda().send(
    new PutFunctionRecursionConfigCommand({
      FunctionName: functionName,
      RecursiveLoop: recursiveLoop,
    }),
  );
}

export async function putProvisionedConcurrency(
  context: LambdaContext,
  functionName: string,
  qualifier: string,
  concurrentExecutions: number,
): Promise<void> {
  await waitUntilReady(context, functionName);
  await context.lambda().send(
    new PutProvisionedConcurrencyConfigCommand({
      FunctionName: functionName,
      Qualifier: qualifier,
      ProvisionedConcurrentExecutions: concurrentExecutions,
    }),
  );
}

export async function deleteProvisionedConcurrency(
  context: LambdaContext,
  functionName: string,
  qualifier: string,
): Promise<void> {
  await context.lambda().send(
    new DeleteProvisionedConcurrencyConfigCommand({
      FunctionName: functionName,
      Qualifier: qualifier,
    }),
  );
}
