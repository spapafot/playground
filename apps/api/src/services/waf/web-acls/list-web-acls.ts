import {
  ListWebACLsCommand,
  type Scope,
  type WAFV2Client,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';
import { listAllPages } from '../waf-common.js';

/** A web ACL as the forms of what it can protect offer it. */
export interface WebAclOptionDto {
  arn: string;
  name: string;
  description: string | null;
}

/** Every web ACL of one scope. Every service that needs the list reads it here. */
export function listWebAclSummaries(client: WAFV2Client, scope: Scope): Promise<WebACLSummary[]> {
  return listAllPages(async (page) => {
    const answer = await client.send(new ListWebACLsCommand({ Scope: scope, ...page }));
    return { items: answer.WebACLs, nextMarker: answer.NextMarker };
  });
}

export async function listWebAclOptions(
  client: WAFV2Client,
  scope: Scope,
): Promise<WebAclOptionDto[]> {
  const summaries = await listWebAclSummaries(client, scope);
  return summaries
    .map(({ ARN: arn = '', Name: name = '', Description: description }) => ({
      arn,
      name,
      description: description || null,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}
