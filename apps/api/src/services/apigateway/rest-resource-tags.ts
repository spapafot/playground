import {
  type APIGatewayClient,
  GetTagsCommand,
  TagResourceCommand,
  UntagResourceCommand,
} from '@aws-sdk/client-api-gateway';
import { diffTags } from '../shared/tags.js';

/** The ARN API Gateway tags an account-wide REST resource by, such as /apikeys/<id>. */
export function restResourceArn(region: string, resourcePath: string): string {
  return `arn:aws:apigateway:${region}::${resourcePath}`;
}

export async function getRestResourceTags(
  client: APIGatewayClient,
  resourceArn: string,
): Promise<Record<string, string>> {
  return (await client.send(new GetTagsCommand({ resourceArn }))).tags ?? {};
}

/** Saves what the user changed between `loaded`, the tags the page was opened with, and `tags`. */
export async function setRestResourceTags(
  client: APIGatewayClient,
  resourceArn: string,
  tags: Record<string, string>,
  loaded?: Record<string, string>,
): Promise<void> {
  const { removedKeys, changedTags } = diffTags(
    await getRestResourceTags(client, resourceArn),
    tags,
    loaded,
  );
  // A refused tag stops the save before any other tag is gone
  if (Object.keys(changedTags).length > 0) {
    await client.send(new TagResourceCommand({ resourceArn, tags: changedTags }));
  }
  if (removedKeys.length > 0) {
    await client.send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
  }
}
