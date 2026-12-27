import {
  ListWebACLsCommand,
  type Scope,
  type WAFV2Client,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';

/** Amplify apps are global, so their web ACLs and IP sets have the CloudFront scope. */
export const SCOPE: Scope = 'CLOUDFRONT';
export const LIST_LIMIT = 100;
const ARN_RESOURCE_INDEX = 5;

interface WafResourceId {
  name: string;
  id: string;
  scope: Scope;
}

/** arn:aws:wafv2:<region>:<account>:global/webacl/<name>/<id> (regional ones say "regional"). */
export function parseWafArn(arn: string): WafResourceId | null {
  const resource = arn.split(':').slice(ARN_RESOURCE_INDEX).join(':');
  const [scopePart, , name, id] = resource.split('/');
  if (!name || !id) return null;
  return { name, id, scope: scopePart === 'global' ? 'CLOUDFRONT' : 'REGIONAL' };
}

/** The WAF lists answer a NextMarker even on their last page, so an empty page ends them. */
export async function collectPages<Item>(
  fetchPage: (marker: string | undefined) => Promise<{ items: Item[]; nextMarker?: string }>,
): Promise<Item[]> {
  const items: Item[] = [];
  const seenMarkers = new Set<string>();
  let marker: string | undefined;
  do {
    const page = await fetchPage(marker);
    items.push(...page.items);
    marker = page.items.length > 0 ? page.nextMarker : undefined;
    if (marker && seenMarkers.has(marker)) break;
    if (marker) seenMarkers.add(marker);
  } while (marker);
  return items;
}

export function listCloudFrontWebAcls(client: WAFV2Client): Promise<WebACLSummary[]> {
  return collectPages(async (marker) => {
    const page = await client.send(
      new ListWebACLsCommand({ Scope: SCOPE, Limit: LIST_LIMIT, NextMarker: marker }),
    );
    return { items: page.WebACLs ?? [], nextMarker: page.NextMarker };
  });
}
