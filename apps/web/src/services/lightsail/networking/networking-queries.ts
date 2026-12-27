import { useQuery, type UseMutationResult, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { StaticIpSummary } from '../instances/instances-types';
import { lightsailQueryKeys, pollWhile, useLightsailMutation } from '../lightsail-queries';
import { networkingApi } from './networking-api';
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

const TRANSITIONAL_LOAD_BALANCER_STATES = new Set(['provisioning']);
const TRANSITIONAL_DISTRIBUTION_STATUSES = new Set(['InProgress']);
const TRANSITIONAL_WEB_ADDRESS_STATES = new Set([
  'Creating',
  'Attaching',
  'Detaching',
  'Transferring',
]);
const TRANSITIONAL_CERTIFICATE_STATUSES = new Set(['PENDING_VALIDATION']);
const TRANSITIONAL_CACHE_RESET_STATUSES = new Set(['InProgress']);

// Sub-resources sit under their resource's key, so invalidating the list refreshes them too
export const networkingQueryKeys = {
  tlsCertificates: (name: string) =>
    [...lightsailQueryKeys.loadBalancer(name), 'certificates'] as const,
  tlsPolicies: ['lightsail', 'load-balancer-tls-policies'] as const,
  cacheReset: (name: string) => [...lightsailQueryKeys.distribution(name), 'cache-reset'] as const,
};

export function isLoadBalancerTransitional(state: string): boolean {
  return TRANSITIONAL_LOAD_BALANCER_STATES.has(state);
}

/** True while a change deploys (the emulator settles it in about half a second). */
export function isDistributionTransitional(status: string): boolean {
  return TRANSITIONAL_DISTRIBUTION_STATUSES.has(status);
}

function isDistributionChanging({ status, webAddress }: DistributionSummary): boolean {
  return (
    isDistributionTransitional(status) ||
    TRANSITIONAL_WEB_ADDRESS_STATES.has(webAddress?.state ?? '')
  );
}

/** Pass enabled false while the static IP is being deleted, so its page does not refetch a 404. */
export function useStaticIp(
  name: string,
  enabled = true,
): UseQueryResult<StaticIpSummary, ApiError> {
  return useQuery<StaticIpSummary, ApiError>({
    queryKey: lightsailQueryKeys.staticIp(name),
    queryFn: () => networkingApi.getStaticIp(name),
    enabled,
  });
}

export function useReleaseStaticIp(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(networkingApi.releaseStaticIp, [lightsailQueryKeys.staticIps], {
    changesCount: true,
  });
}

export function useLoadBalancers(): UseQueryResult<LoadBalancerSummary[], ApiError> {
  return useQuery<LoadBalancerSummary[], ApiError>({
    queryKey: lightsailQueryKeys.loadBalancers,
    queryFn: networkingApi.listLoadBalancers,
    refetchInterval: pollWhile((loadBalancers: LoadBalancerSummary[]) =>
      loadBalancers.some((loadBalancer) => isLoadBalancerTransitional(loadBalancer.state)),
    ),
  });
}

/** Pass enabled false while the load balancer is being deleted. */
export function useLoadBalancer(
  name: string,
  enabled = true,
): UseQueryResult<LoadBalancerSummary, ApiError> {
  return useQuery<LoadBalancerSummary, ApiError>({
    queryKey: lightsailQueryKeys.loadBalancer(name),
    queryFn: () => networkingApi.getLoadBalancer(name),
    enabled,
    refetchInterval: pollWhile((loadBalancer: LoadBalancerSummary) =>
      isLoadBalancerTransitional(loadBalancer.state),
    ),
  });
}

export function useLoadBalancerCertificates(
  name: string,
): UseQueryResult<LoadBalancerTlsCertificate[], ApiError> {
  return useQuery<LoadBalancerTlsCertificate[], ApiError>({
    queryKey: networkingQueryKeys.tlsCertificates(name),
    queryFn: () => networkingApi.listTlsCertificates(name),
    refetchInterval: pollWhile((certificates: LoadBalancerTlsCertificate[]) =>
      certificates.some((certificate) => TRANSITIONAL_CERTIFICATE_STATUSES.has(certificate.status)),
    ),
  });
}

export function useTlsPolicies(): UseQueryResult<LoadBalancerTlsPolicy[], ApiError> {
  return useQuery<LoadBalancerTlsPolicy[], ApiError>({
    queryKey: networkingQueryKeys.tlsPolicies,
    queryFn: networkingApi.listTlsPolicies,
    staleTime: Infinity,
  });
}

export function useCreateLoadBalancer(): UseMutationResult<
  LoadBalancerSummary,
  ApiError,
  CreateLoadBalancerInput
> {
  return useLightsailMutation(
    networkingApi.createLoadBalancer,
    [lightsailQueryKeys.loadBalancers],
    {
      changesCount: true,
    },
  );
}

export function useDeleteLoadBalancer(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    networkingApi.deleteLoadBalancer,
    [lightsailQueryKeys.loadBalancers],
    {
      changesCount: true,
    },
  );
}

export function useAttachInstances(): UseMutationResult<
  void,
  ApiError,
  { loadBalancerName: string; instanceNames: string[] }
> {
  return useLightsailMutation(networkingApi.attachInstances, [lightsailQueryKeys.loadBalancers]);
}

export function useDetachInstance(): UseMutationResult<
  void,
  ApiError,
  { loadBalancerName: string; instanceName: string }
> {
  return useLightsailMutation(networkingApi.detachInstance, [lightsailQueryKeys.loadBalancers]);
}

export function useUpdateLoadBalancerAttributes(): UseMutationResult<
  void,
  ApiError,
  { loadBalancerName: string; attributes: LoadBalancerAttributesInput }
> {
  return useLightsailMutation(networkingApi.updateAttributes, [lightsailQueryKeys.loadBalancers]);
}

export function useSetLoadBalancerIpAddressType(): UseMutationResult<
  void,
  ApiError,
  IpAddressTypeChange
> {
  return useLightsailMutation(networkingApi.setLoadBalancerIpAddressType, [
    lightsailQueryKeys.loadBalancers,
  ]);
}

export function useCreateTlsCertificate(): UseMutationResult<
  LoadBalancerTlsCertificate,
  ApiError,
  { loadBalancerName: string; certificate: CreateTlsCertificateInput }
> {
  return useLightsailMutation(networkingApi.createTlsCertificate, [
    lightsailQueryKeys.loadBalancers,
  ]);
}

export function useAttachTlsCertificate(): UseMutationResult<
  void,
  ApiError,
  { loadBalancerName: string; certificateName: string }
> {
  return useLightsailMutation(networkingApi.attachTlsCertificate, [
    lightsailQueryKeys.loadBalancers,
  ]);
}

export function useDeleteTlsCertificate(): UseMutationResult<
  void,
  ApiError,
  { loadBalancerName: string; certificateName: string; force: boolean }
> {
  return useLightsailMutation(networkingApi.deleteTlsCertificate, [
    lightsailQueryKeys.loadBalancers,
  ]);
}

export function useDistributions(): UseQueryResult<DistributionSummary[], ApiError> {
  return useQuery<DistributionSummary[], ApiError>({
    queryKey: lightsailQueryKeys.distributions,
    queryFn: networkingApi.listDistributions,
    refetchInterval: pollWhile((distributions: DistributionSummary[]) =>
      distributions.some(isDistributionChanging),
    ),
  });
}

/** Pass enabled false while the distribution is being deleted. */
export function useDistribution(
  name: string,
  enabled = true,
): UseQueryResult<DistributionSummary, ApiError> {
  return useQuery<DistributionSummary, ApiError>({
    queryKey: lightsailQueryKeys.distribution(name),
    queryFn: () => networkingApi.getDistribution(name),
    enabled,
    refetchInterval: pollWhile(isDistributionChanging),
  });
}

export function useLatestCacheReset(
  name: string,
): UseQueryResult<DistributionCacheReset | null, ApiError> {
  return useQuery<DistributionCacheReset | null, ApiError>({
    queryKey: networkingQueryKeys.cacheReset(name),
    queryFn: () => networkingApi.getLatestCacheReset(name),
    refetchInterval: pollWhile(
      (reset: DistributionCacheReset | null) =>
        reset !== null && TRANSITIONAL_CACHE_RESET_STATUSES.has(reset.status),
    ),
  });
}

export function useCreateDistribution(): UseMutationResult<
  DistributionSummary,
  ApiError,
  CreateDistributionInput
> {
  return useLightsailMutation(
    networkingApi.createDistribution,
    [lightsailQueryKeys.distributions, lightsailQueryKeys.webAddresses],
    {
      changesCount: true,
    },
  );
}

export function useUpdateDistribution(): UseMutationResult<
  void,
  ApiError,
  { name: string; update: UpdateDistributionInput }
> {
  return useLightsailMutation(networkingApi.updateDistribution, [lightsailQueryKeys.distributions]);
}

export function useSetPrivateOriginAccess(): UseMutationResult<
  void,
  ApiError,
  PrivateOriginAccessChange
> {
  return useLightsailMutation(networkingApi.setPrivateOriginAccess, [
    lightsailQueryKeys.distributions,
  ]);
}

export function useSaveErrorResponse(): UseMutationResult<void, ApiError, SaveErrorResponseInput> {
  return useLightsailMutation(networkingApi.saveErrorResponse, [lightsailQueryKeys.distributions]);
}

export function useDeleteErrorResponse(): UseMutationResult<
  void,
  ApiError,
  { name: string; errorCode: number }
> {
  return useLightsailMutation(networkingApi.deleteErrorResponse, [
    lightsailQueryKeys.distributions,
  ]);
}

export function useSetWafEnabled(): UseMutationResult<
  void,
  ApiError,
  { name: string; isEnabled: boolean }
> {
  return useLightsailMutation(networkingApi.setWafEnabled, [lightsailQueryKeys.distributions]);
}

export function useSaveWafRuleGroup(): UseMutationResult<void, ApiError, SaveWafRuleGroupInput> {
  return useLightsailMutation(networkingApi.saveWafRuleGroup, [lightsailQueryKeys.distributions]);
}

export function useDeleteWafRuleGroup(): UseMutationResult<
  void,
  ApiError,
  { name: string; ruleGroup: string }
> {
  return useLightsailMutation(networkingApi.deleteWafRuleGroup, [lightsailQueryKeys.distributions]);
}

export function useTurnOffWafRuleGroups(): UseMutationResult<
  void,
  ApiError,
  { name: string; ruleGroups: string[] }
> {
  return useLightsailMutation(networkingApi.turnOffWafRuleGroups, [
    lightsailQueryKeys.distributions,
  ]);
}

export function useSetDistributionIpAddressType(): UseMutationResult<
  void,
  ApiError,
  IpAddressTypeChange
> {
  return useLightsailMutation(networkingApi.setDistributionIpAddressType, [
    lightsailQueryKeys.distributions,
  ]);
}

export function useUpdateDistributionBundle(): UseMutationResult<
  void,
  ApiError,
  DistributionPlanChange
> {
  return useLightsailMutation(networkingApi.updateDistributionBundle, [
    lightsailQueryKeys.distributions,
  ]);
}

export function useDeleteDistribution(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(
    networkingApi.deleteDistribution,
    [lightsailQueryKeys.distributions],
    {
      changesCount: true,
    },
  );
}

export function useResetDistributionCache(): UseMutationResult<
  DistributionCacheReset,
  ApiError,
  string
> {
  return useLightsailMutation(networkingApi.resetCache, [lightsailQueryKeys.distributions]);
}

// The certificate's in-use count changes too, so the certificates refresh
export function useAttachDistributionCertificate(): UseMutationResult<
  void,
  ApiError,
  { name: string; certificateName: string }
> {
  return useLightsailMutation(networkingApi.attachCertificate, [
    lightsailQueryKeys.distributions,
    lightsailQueryKeys.certificates,
  ]);
}

export function useDetachDistributionCertificate(): UseMutationResult<void, ApiError, string> {
  return useLightsailMutation(networkingApi.detachCertificate, [
    lightsailQueryKeys.distributions,
    lightsailQueryKeys.certificates,
  ]);
}
