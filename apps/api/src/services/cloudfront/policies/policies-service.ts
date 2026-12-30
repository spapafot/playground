import {
  type CloudFrontClient,
  ListCachePoliciesCommand,
  ListOriginRequestPoliciesCommand,
  ListResponseHeadersPoliciesCommand,
} from '@aws-sdk/client-cloudfront';

/** What a behavior needs to choose a policy. */
export interface PolicyOption {
  id: string;
  name: string;
  description: string | null;
  isManaged: boolean;
}

export interface PolicyOptions {
  cachePolicies: PolicyOption[];
  originRequestPolicies: PolicyOption[];
  responseHeadersPolicies: PolicyOption[];
}

interface PolicyPage {
  items: PolicyOption[];
  nextMarker: string | undefined;
}

const MANAGED_TYPE = 'managed';

function toOption(
  type: string | undefined,
  id: string | undefined,
  config: { Name?: string | undefined; Comment?: string | undefined } | undefined,
): PolicyOption {
  return {
    id: id ?? '',
    name: config?.Name ?? '',
    description: config?.Comment || null,
    isManaged: type === MANAGED_TYPE,
  };
}

/** The SDK has no paginators for policies. */
async function readPages(
  readPage: (marker: string | undefined) => Promise<PolicyPage>,
): Promise<PolicyOption[]> {
  const options: PolicyOption[] = [];
  let marker: string | undefined;
  do {
    const page = await readPage(marker);
    options.push(...page.items);
    marker = page.nextMarker || undefined;
  } while (marker);
  return options;
}

export function createPoliciesService(getClient: () => CloudFrontClient) {
  async function listPolicyOptions(): Promise<PolicyOptions> {
    const client = getClient();
    const [cachePolicies, originRequestPolicies, responseHeadersPolicies] = await Promise.all([
      readPages(async (Marker) => {
        const { CachePolicyList: list } = await client.send(
          new ListCachePoliciesCommand({ Marker }),
        );
        return {
          items: (list?.Items ?? []).map(({ Type, CachePolicy }) =>
            toOption(Type, CachePolicy?.Id, CachePolicy?.CachePolicyConfig),
          ),
          nextMarker: list?.NextMarker,
        };
      }),
      readPages(async (Marker) => {
        const { OriginRequestPolicyList: list } = await client.send(
          new ListOriginRequestPoliciesCommand({ Marker }),
        );
        return {
          items: (list?.Items ?? []).map(({ Type, OriginRequestPolicy }) =>
            toOption(Type, OriginRequestPolicy?.Id, OriginRequestPolicy?.OriginRequestPolicyConfig),
          ),
          nextMarker: list?.NextMarker,
        };
      }),
      readPages(async (Marker) => {
        const { ResponseHeadersPolicyList: list } = await client.send(
          new ListResponseHeadersPoliciesCommand({ Marker }),
        );
        return {
          items: (list?.Items ?? []).map(({ Type, ResponseHeadersPolicy }) =>
            toOption(
              Type,
              ResponseHeadersPolicy?.Id,
              ResponseHeadersPolicy?.ResponseHeadersPolicyConfig,
            ),
          ),
          nextMarker: list?.NextMarker,
        };
      }),
    ]);
    return { cachePolicies, originRequestPolicies, responseHeadersPolicies };
  }

  return { listPolicyOptions };
}

export type PoliciesService = ReturnType<typeof createPoliciesService>;
