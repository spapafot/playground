import {
  ListWebACLsCommand,
  type Scope,
  type WAFV2Client,
  type WebACLSummary,
} from '@aws-sdk/client-wafv2';

export interface WebAclDto {
  id: string;
  name: string;
  arn: string;
  /** "CLOUDFRONT" for distributions and Amplify apps, "REGIONAL" for everything else. */
  scope: Scope;
  description: string | null;
}

const SCOPES: readonly Scope[] = ['REGIONAL', 'CLOUDFRONT'];
const LIST_LIMIT = 100;

export function toWebAcl(webAcl: WebACLSummary, scope: Scope): WebAclDto {
  return {
    id: webAcl.Id ?? '',
    name: webAcl.Name ?? '',
    arn: webAcl.ARN ?? '',
    scope,
    description: webAcl.Description || null,
  };
}

export function createWafService(getClient: () => WAFV2Client) {
  async function listWebAclsOfScope(scope: Scope): Promise<WebAclDto[]> {
    const webAcls: WebAclDto[] = [];
    let marker: string | undefined;
    do {
      const page = await getClient().send(
        new ListWebACLsCommand({ Scope: scope, Limit: LIST_LIMIT, NextMarker: marker }),
      );
      const items = page.WebACLs ?? [];
      webAcls.push(...items.map((webAcl) => toWebAcl(webAcl, scope)));
      // The emulator sends a marker with the last page too, so a short page ends the list
      marker = items.length < LIST_LIMIT ? undefined : page.NextMarker;
    } while (marker);
    return webAcls;
  }

  async function listWebAcls(): Promise<WebAclDto[]> {
    return (await Promise.all(SCOPES.map(listWebAclsOfScope))).flat();
  }

  async function countWebAcls(): Promise<number> {
    return (await listWebAcls()).length;
  }

  return { listWebAcls, countWebAcls };
}

export type WafService = ReturnType<typeof createWafService>;
