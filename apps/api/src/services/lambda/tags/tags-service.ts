import { ListTagsCommand, TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-lambda';
import { diffTags } from '../../shared/tags.js';
import { getConfiguration } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** Tags of any Lambda resource: a function, an event source mapping, a code signing config. */
export async function listResourceTags(
  context: LambdaContext,
  resourceArn: string,
): Promise<Record<string, string>> {
  const { Tags: tags } = await context
    .lambda()
    .send(new ListTagsCommand({ Resource: resourceArn }));
  return tags ?? {};
}

export async function setResourceTags(
  context: LambdaContext,
  resourceArn: string,
  tags: Record<string, string>,
): Promise<void> {
  const diff = diffTags(await listResourceTags(context, resourceArn), tags);
  if (diff.removedKeys.length > 0) {
    await context
      .lambda()
      .send(new UntagResourceCommand({ Resource: resourceArn, TagKeys: diff.removedKeys }));
  }
  if (Object.keys(diff.changedTags).length > 0) {
    await context
      .lambda()
      .send(new TagResourceCommand({ Resource: resourceArn, Tags: diff.changedTags }));
  }
}

async function functionArn(context: LambdaContext, functionName: string): Promise<string> {
  return (await getConfiguration(context, functionName)).FunctionArn ?? '';
}

export async function listFunctionTags(
  context: LambdaContext,
  functionName: string,
): Promise<Record<string, string>> {
  return listResourceTags(context, await functionArn(context, functionName));
}

export async function setFunctionTags(
  context: LambdaContext,
  functionName: string,
  tags: Record<string, string>,
): Promise<void> {
  await setResourceTags(context, await functionArn(context, functionName), tags);
}
