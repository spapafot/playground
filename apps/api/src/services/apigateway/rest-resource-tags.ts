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

/** Replaces the resource's tags with the given set, as the console's Manage tags dialog saves. */
export async function setRestResourceTags(
  client: APIGatewayClient,
  resourceArn: string,
  tags: Record<string, string>,
): Promise<void> {
  const { removedKeys, changedTags } = diffTags(
    await getRestResourceTags(client, resourceArn),
    tags,
  );
  if (removedKeys.length > 0) {
    await client.send(new UntagResourceCommand({ resourceArn, tagKeys: removedKeys }));
  }
  if (Object.keys(changedTags).length > 0) {
    await client.send(new TagResourceCommand({ resourceArn, tags: changedTags }));
  }
}
