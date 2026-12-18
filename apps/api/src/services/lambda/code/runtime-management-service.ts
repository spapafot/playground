import {
  GetRuntimeManagementConfigCommand,
  PutRuntimeManagementConfigCommand,
  type UpdateRuntimeOn,
} from '@aws-sdk/client-lambda';
import { waitUntilReady } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

export interface RuntimeManagement {
  updateRuntimeOn: string;
  /** Only set when the runtime version is pinned ("Manual"). */
  runtimeVersionArn: string | null;
}

export interface RuntimeManagementInput {
  updateRuntimeOn: UpdateRuntimeOn;
  runtimeVersionArn?: string;
}

export async function getRuntimeManagement(
  context: LambdaContext,
  functionName: string,
  qualifier?: string,
): Promise<RuntimeManagement> {
  const response = await context
    .lambda()
    .send(
      new GetRuntimeManagementConfigCommand({ FunctionName: functionName, Qualifier: qualifier }),
    );
  return {
    updateRuntimeOn: response.UpdateRuntimeOn ?? 'Auto',
    runtimeVersionArn: response.RuntimeVersionArn ?? null,
  };
}

export async function setRuntimeManagement(
  context: LambdaContext,
  functionName: string,
  { updateRuntimeOn, runtimeVersionArn }: RuntimeManagementInput,
): Promise<RuntimeManagement> {
  await waitUntilReady(context, functionName);
  await context.lambda().send(
    new PutRuntimeManagementConfigCommand({
      FunctionName: functionName,
      UpdateRuntimeOn: updateRuntimeOn,
      RuntimeVersionArn: runtimeVersionArn,
    }),
  );
  await waitUntilReady(context, functionName);
  return getRuntimeManagement(context, functionName);
}
