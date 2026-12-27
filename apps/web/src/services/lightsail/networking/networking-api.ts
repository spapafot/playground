import { request } from '../../../api/client';
import type { StaticIpSummary } from '../instances/instances-types';
import { resourceApiPath } from '../lightsail-api';
import type {
  CreateDistributionInput,
  CreateLoadBalancerInput,
  CreateTlsCertificateInput,
  DistributionCacheReset,
  DistributionPlanChange,
  DistributionSummary,
  IpAddressTypeChange,
  LoadBalancerAttributesInput,
  LoadBalancerSummary,
  LoadBalancerTlsCertificate,
  LoadBalancerTlsPolicy,
  PrivateOriginAccessChange,
  SaveErrorResponseInput,
  SaveWafRuleGroupInput,
  UpdateDistributionInput,
} from './networking-types';

const BASE = '/lightsail';

function loadBalancerPath(name: string, suffix = ''): string {
  return `${resourceApiPath('load-balancers', name)}${suffix}`;
}

function distributionPath(name: string, suffix = ''): string {
  return `${resourceApiPath('distributions', name)}${suffix}`;
}

/**
 * Load balancers and distributions, plus the two static IP calls the instances area's web API
 * does not have (one static IP, release). The other static IP calls are instancesApi's.
 */
export const networkingApi = {
  getStaticIp: async (name: string): Promise<StaticIpSummary> =>
    (await request<{ staticIp: StaticIpSummary }>(resourceApiPath('static-ips', name))).staticIp,
  releaseStaticIp: async (name: string): Promise<void> => {
    await request<void>(resourceApiPath('static-ips', name), { method: 'DELETE' });
  },

  listLoadBalancers: async (): Promise<LoadBalancerSummary[]> =>
    (await request<{ loadBalancers: LoadBalancerSummary[] }>(`${BASE}/load-balancers`))
      .loadBalancers,
  getLoadBalancer: async (name: string): Promise<LoadBalancerSummary> =>
    (await request<{ loadBalancer: LoadBalancerSummary }>(loadBalancerPath(name))).loadBalancer,
  createLoadBalancer: async (input: CreateLoadBalancerInput): Promise<LoadBalancerSummary> =>
    (
      await request<{ loadBalancer: LoadBalancerSummary }>(`${BASE}/load-balancers`, {
        method: 'POST',
        body: input,
      })
    ).loadBalancer,
  deleteLoadBalancer: async (name: string): Promise<void> => {
    await request<void>(loadBalancerPath(name), { method: 'DELETE' });
  },
  attachInstances: async ({
    loadBalancerName,
    instanceNames,
  }: {
    loadBalancerName: string;
    instanceNames: string[];
  }): Promise<void> => {
    await request<void>(loadBalancerPath(loadBalancerName, '/instances'), {
      method: 'POST',
      body: { instanceNames },
    });
  },
  detachInstance: async ({
    loadBalancerName,
    instanceName,
  }: {
    loadBalancerName: string;
    instanceName: string;
  }): Promise<void> => {
    await request<void>(
      loadBalancerPath(loadBalancerName, `/instances/${encodeURIComponent(instanceName)}`),
      { method: 'DELETE' },
    );
  },
  updateAttributes: async ({
    loadBalancerName,
    attributes,
  }: {
    loadBalancerName: string;
    attributes: LoadBalancerAttributesInput;
  }): Promise<void> => {
    await request<void>(loadBalancerPath(loadBalancerName, '/attributes'), {
      method: 'PATCH',
      body: attributes,
    });
  },
  listTlsCertificates: async (loadBalancerName: string): Promise<LoadBalancerTlsCertificate[]> =>
    (
      await request<{ certificates: LoadBalancerTlsCertificate[] }>(
        loadBalancerPath(loadBalancerName, '/certificates'),
      )
    ).certificates,
  createTlsCertificate: async ({
    loadBalancerName,
    certificate,
  }: {
    loadBalancerName: string;
    certificate: CreateTlsCertificateInput;
  }): Promise<LoadBalancerTlsCertificate> =>
    (
      await request<{ certificate: LoadBalancerTlsCertificate }>(
        loadBalancerPath(loadBalancerName, '/certificates'),
        { method: 'POST', body: certificate },
      )
    ).certificate,
  attachTlsCertificate: async ({
    loadBalancerName,
    certificateName,
  }: {
    loadBalancerName: string;
    certificateName: string;
  }): Promise<void> => {
    await request<void>(
      loadBalancerPath(
        loadBalancerName,
        `/certificates/${encodeURIComponent(certificateName)}/attach`,
      ),
      { method: 'POST' },
    );
  },
  deleteTlsCertificate: async ({
    loadBalancerName,
    certificateName,
    force,
  }: {
    loadBalancerName: string;
    certificateName: string;
    force: boolean;
  }): Promise<void> => {
    const query = force ? '?force=true' : '';
    await request<void>(
      loadBalancerPath(
        loadBalancerName,
        `/certificates/${encodeURIComponent(certificateName)}${query}`,
      ),
      { method: 'DELETE' },
    );
  },
  listTlsPolicies: async (): Promise<LoadBalancerTlsPolicy[]> =>
    (await request<{ tlsPolicies: LoadBalancerTlsPolicy[] }>(`${BASE}/load-balancer-tls-policies`))
      .tlsPolicies,

  listDistributions: async (): Promise<DistributionSummary[]> =>
    (await request<{ distributions: DistributionSummary[] }>(`${BASE}/distributions`))
      .distributions,
  getDistribution: async (name: string): Promise<DistributionSummary> =>
    (await request<{ distribution: DistributionSummary }>(distributionPath(name))).distribution,
  createDistribution: async (input: CreateDistributionInput): Promise<DistributionSummary> =>
    (
      await request<{ distribution: DistributionSummary }>(`${BASE}/distributions`, {
        method: 'POST',
        body: input,
      })
    ).distribution,
  updateDistribution: async ({
    name,
    update,
  }: {
    name: string;
    update: UpdateDistributionInput;
  }): Promise<void> => {
    await request<void>(distributionPath(name), { method: 'PATCH', body: update });
  },
  setPrivateOriginAccess: async ({ name, ...change }: PrivateOriginAccessChange) => {
    await request<void>(distributionPath(name, '/private-origin-access'), {
      method: 'PUT',
      body: change,
    });
  },
  saveErrorResponse: async ({ name, errorCode, ...input }: SaveErrorResponseInput) => {
    await request<void>(distributionPath(name, `/error-responses/${errorCode}`), {
      method: 'PUT',
      body: input,
    });
  },
  deleteErrorResponse: async ({ name, errorCode }: { name: string; errorCode: number }) => {
    await request<void>(distributionPath(name, `/error-responses/${errorCode}`), {
      method: 'DELETE',
    });
  },
  setWafEnabled: async ({ name, isEnabled }: { name: string; isEnabled: boolean }) => {
    await request<void>(distributionPath(name, '/waf'), { method: 'PUT', body: { isEnabled } });
  },
  saveWafRuleGroup: async ({ name, ruleGroup, settings, loaded }: SaveWafRuleGroupInput) => {
    await request<void>(
      distributionPath(name, `/waf/rule-groups/${encodeURIComponent(ruleGroup)}`),
      {
        method: 'PUT',
        body: { ...settings, loaded },
      },
    );
  },
  deleteWafRuleGroup: async ({ name, ruleGroup }: { name: string; ruleGroup: string }) => {
    await request<void>(
      distributionPath(name, `/waf/rule-groups/${encodeURIComponent(ruleGroup)}`),
      {
        method: 'DELETE',
      },
    );
  },
  turnOffWafRuleGroups: async ({ name, ruleGroups }: { name: string; ruleGroups: string[] }) => {
    await request<void>(distributionPath(name, '/waf/rule-groups/turn-off'), {
      method: 'POST',
      body: { ruleGroups },
    });
  },
  setDistributionIpAddressType: async ({ name, ipAddressType }: IpAddressTypeChange) => {
    await request<void>(distributionPath(name, '/ip-address-type'), {
      method: 'PUT',
      body: { ipAddressType },
    });
  },
  setLoadBalancerIpAddressType: async ({ name, ipAddressType }: IpAddressTypeChange) => {
    await request<void>(loadBalancerPath(name, '/ip-address-type'), {
      method: 'PUT',
      body: { ipAddressType },
    });
  },
  updateDistributionBundle: async ({ name, ...change }: DistributionPlanChange): Promise<void> => {
    await request<void>(distributionPath(name, '/bundle'), { method: 'PUT', body: change });
  },
  deleteDistribution: async (name: string): Promise<void> => {
    await request<void>(distributionPath(name), { method: 'DELETE' });
  },
  resetCache: async (name: string): Promise<DistributionCacheReset> =>
    (
      await request<{ cacheReset: DistributionCacheReset }>(
        distributionPath(name, '/cache-reset'),
        {
          method: 'POST',
        },
      )
    ).cacheReset,
  getLatestCacheReset: async (name: string): Promise<DistributionCacheReset | null> =>
    (
      await request<{ cacheReset: DistributionCacheReset | null }>(
        distributionPath(name, '/cache-reset'),
      )
    ).cacheReset,
  attachCertificate: async ({
    name,
    certificateName,
  }: {
    name: string;
    certificateName: string;
  }): Promise<void> => {
    await request<void>(distributionPath(name, '/certificate'), {
      method: 'POST',
      body: { certificateName },
    });
  },
  detachCertificate: async (name: string): Promise<void> => {
    await request<void>(distributionPath(name, '/certificate'), { method: 'DELETE' });
  },
};
