import { PublishVersionCommand, paginateListVersionsByFunction } from '@aws-sdk/client-lambda';
import {
  type FunctionConfiguration,
  toFunctionConfiguration,
} from '../functions/functions-service.js';
import { LATEST_VERSION, waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

export async function listVersions(
  context: LambdaContext,
  functionName: string,
): Promise<FunctionConfiguration[]> {
  const versions: FunctionConfiguration[] = [];
  const paginator = paginateListVersionsByFunction(
    { client: context.lambda() },
    { FunctionName: functionName },
  );
  for await (const page of paginator) {
    for (const version of page.Versions ?? []) {
      if (version.Version !== LATEST_VERSION) versions.push(toFunctionConfiguration(version));
    }
  }
  return versions;
}

export async function publishVersion(
  context: LambdaContext,
  functionName: string,
  description: string | undefined,
): Promise<FunctionConfiguration> {
  await waitUntilReady(context, functionName);
  const published = await context
    .lambda()
    .send(new PublishVersionCommand({ FunctionName: functionName, Description: description }));
  return toFunctionConfiguration(published);
}
