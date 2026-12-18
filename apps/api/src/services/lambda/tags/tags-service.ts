import { ListTagsCommand, TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-lambda';
import {
  ListTagsCommand as ListWebTagsCommand,
  TagResourceCommand as TagWebResourceCommand,
  UntagResourceCommand as UntagWebResourceCommand,
} from '@aws-sdk/client-lambda-web';
import { diffTags } from '../../shared/tags.js';
import { getConfiguration } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

/** Tags of any Lambda resource: a function, an event source mapping, a code signing config. */
/** Web Functions have their own tagging operations; every other Lambda resource uses Lambda's. */
function isWebFunctionArn(resourceArn: string): boolean {
  return resourceArn.includes(':web-function/');
}

export async function listResourceTags(
  context: LambdaContext,
  resourceArn: string,
): Promise<Record<string, string>> {
  if (isWebFunctionArn(resourceArn)) {
    const { tags } = await context
      .lambdaWeb()
      .send(new ListWebTagsCommand({ resource: resourceArn }));
    return tags ?? {};
  }
  const { Tags: tags } = await context
    .lambda()
    .send(new ListTagsCommand({ Resource: resourceArn }));
  return tags ?? {};
}

async function untagResource(context: LambdaContext, resourceArn: string, keys: string[]) {
  if (isWebFunctionArn(resourceArn)) {
    await context
      .lambdaWeb()
      .send(new UntagWebResourceCommand({ resource: resourceArn, tagKeys: keys }));
    return;
  }
  await context.lambda().send(new UntagResourceCommand({ Resource: resourceArn, TagKeys: keys }));
}

async function tagResource(
  context: LambdaContext,
  resourceArn: string,
  tags: Record<string, string>,
) {
  if (isWebFunctionArn(resourceArn)) {
    await context.lambdaWeb().send(new TagWebResourceCommand({ resource: resourceArn, tags }));
    return;
  }
  await context.lambda().send(new TagResourceCommand({ Resource: resourceArn, Tags: tags }));
}

export async function setResourceTags(
  context: LambdaContext,
  resourceArn: string,
  tags: Record<string, string>,
): Promise<void> {
  const diff = diffTags(await listResourceTags(context, resourceArn), tags);
  if (diff.removedKeys.length > 0) await untagResource(context, resourceArn, diff.removedKeys);
  if (Object.keys(diff.changedTags).length > 0) {
    await tagResource(context, resourceArn, diff.changedTags);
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
