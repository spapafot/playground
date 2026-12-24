import {
  AssociateWebACLCommand,
  DisassociateWebACLCommand,
  GetWebACLForResourceCommand,
  ListWebACLsCommand,
  type WAFV2Client,
} from '@aws-sdk/client-wafv2';

/** Load balancers are regional; the web ACLs of Amplify apps have the CloudFront scope. */
const SCOPE = 'REGIONAL';
const LIST_LIMIT = 100;

export interface WebAclSummary {
  name: string;
  arn: string;
  description: string | null;
}

export async function listWebAcls(client: WAFV2Client): Promise<WebAclSummary[]> {
  const webAcls: WebAclSummary[] = [];
  let marker: string | undefined;
  do {
    const page = await client.send(
      new ListWebACLsCommand({ Scope: SCOPE, Limit: LIST_LIMIT, NextMarker: marker }),
    );
    const items = page.WebACLs ?? [];
    webAcls.push(
      ...items.map((webAcl) => ({
        name: webAcl.Name ?? '',
        arn: webAcl.ARN ?? '',
        description: webAcl.Description || null,
      })),
    );
    // The emulator sends a marker with the last page too, so a short page ends the list
    marker = items.length < LIST_LIMIT ? undefined : page.NextMarker;
  } while (marker);
  return webAcls.sort((left, right) => left.name.localeCompare(right.name));
}

export async function getWebAcl(
  client: WAFV2Client,
  loadBalancerArn: string,
): Promise<WebAclSummary | null> {
  const { WebACL: webAcl } = await client.send(
    new GetWebACLForResourceCommand({ ResourceArn: loadBalancerArn }),
  );
  if (!webAcl?.ARN) return null;
  return {
    name: webAcl.Name ?? '',
    arn: webAcl.ARN,
    description: webAcl.Description || null,
  };
}

/** Protects the load balancer with a web ACL, in place of the one it had; null takes it off. */
export async function setWebAcl(
  client: WAFV2Client,
  loadBalancerArn: string,
  webAclArn: string | null,
): Promise<void> {
  if (webAclArn === null) {
    await client.send(new DisassociateWebACLCommand({ ResourceArn: loadBalancerArn }));
    return;
  }
  await client.send(
    new AssociateWebACLCommand({ ResourceArn: loadBalancerArn, WebACLArn: webAclArn }),
  );
}

/**
 * Deletes a load balancer after taking its web ACL off. The emulator keeps the association of a
 * deleted load balancer, which can then not be removed, so the web ACL could never be deleted.
 * When the delete is refused, by deletion protection for example, the web ACL goes back on.
 */
export async function deleteWithoutWebAcl(
  client: WAFV2Client,
  loadBalancerArn: string,
  deleteLoadBalancer: () => Promise<unknown>,
): Promise<void> {
  const webAcl = await getWebAcl(client, loadBalancerArn);
  if (webAcl) await setWebAcl(client, loadBalancerArn, null);
  try {
    await deleteLoadBalancer();
  } catch (error) {
    if (webAcl) await setWebAcl(client, loadBalancerArn, webAcl.arn);
    throw error;
  }
}
