import { ListTagsCommand, TagResourceCommand, UntagResourceCommand } from '@aws-sdk/client-lambda';
import {
  ListTagsCommand as ListMicrovmTagsCommand,
  TagResourceCommand as TagMicrovmResourceCommand,
  UntagResourceCommand as UntagMicrovmResourceCommand,
} from '@aws-sdk/client-lambda-microvms';
import {
  ListTagsCommand as ListWebTagsCommand,
  TagResourceCommand as TagWebResourceCommand,
  UntagResourceCommand as UntagWebResourceCommand,
} from '@aws-sdk/client-lambda-web';
import { diffTags } from '../../shared/tags.js';
import { getConfiguration } from '../lambda-common.js';
import type { LambdaContext } from '../lambda-context.js';

interface TagOperations {
  list: () => Promise<Record<string, string>>;
  tag: (tags: Record<string, string>) => Promise<unknown>;
  untag: (keys: string[]) => Promise<unknown>;
}

/**
 * Web Functions and MicroVM images have their own tagging operations; functions, event source
 * mappings, code signing configurations and capacity providers use Lambda's.
 */
function tagOperations(context: LambdaContext, resourceArn: string): TagOperations {
  if (resourceArn.includes(':web-function/')) {
    const web = context.lambdaWeb();
    return {
      list: async () =>
        (await web.send(new ListWebTagsCommand({ resource: resourceArn }))).tags ?? {},
      tag: (tags) => web.send(new TagWebResourceCommand({ resource: resourceArn, tags })),
      untag: (keys) =>
        web.send(new UntagWebResourceCommand({ resource: resourceArn, tagKeys: keys })),
    };
  }
  if (resourceArn.includes(':microvm-image:')) {
    const microvms = context.lambdaMicrovms();
    return {
      list: async () =>
        (await microvms.send(new ListMicrovmTagsCommand({ Resource: resourceArn }))).Tags ?? {},
      tag: (tags) =>
        microvms.send(new TagMicrovmResourceCommand({ Resource: resourceArn, Tags: tags })),
      untag: (keys) =>
        microvms.send(new UntagMicrovmResourceCommand({ Resource: resourceArn, TagKeys: keys })),
    };
  }
  const lambda = context.lambda();
  return {
    list: async () =>
      (await lambda.send(new ListTagsCommand({ Resource: resourceArn }))).Tags ?? {},
    tag: (tags) => lambda.send(new TagResourceCommand({ Resource: resourceArn, Tags: tags })),
    untag: (keys) =>
      lambda.send(new UntagResourceCommand({ Resource: resourceArn, TagKeys: keys })),
  };
}

export async function listResourceTags(
  context: LambdaContext,
  resourceArn: string,
): Promise<Record<string, string>> {
  return tagOperations(context, resourceArn).list();
}

export async function setResourceTags(
  context: LambdaContext,
  resourceArn: string,
  tags: Record<string, string>,
  /** The tags that the page was opened with. */
  loaded?: Record<string, string>,
): Promise<void> {
  const operations = tagOperations(context, resourceArn);
  const diff = diffTags(await operations.list(), tags, loaded);
  // A refused tag stops the save before any other tag is gone
  if (Object.keys(diff.changedTags).length > 0) await operations.tag(diff.changedTags);
  if (diff.removedKeys.length > 0) await operations.untag(diff.removedKeys);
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
  loaded?: Record<string, string>,
): Promise<void> {
  await setResourceTags(context, await functionArn(context, functionName), tags, loaded);
}
