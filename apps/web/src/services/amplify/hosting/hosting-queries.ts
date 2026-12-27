import {
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
  type UseQueryResult,
} from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { amplifyQueryKeys, invalidateAmplifyApp } from '../amplify-queries';
import type { AmplifyApp } from '../amplify-types';
import { hostingApi } from './hosting-api';
import type {
  AccessControl,
  AccessControlInput,
  BuildNotification,
  CacheConfigType,
  CreateDomainInput,
  CustomDomain,
  CustomHeaders,
  CustomHeadersChange,
  CustomRulesChange,
  Firewall,
  FirewallInput,
  SavedFirewall,
  NotificationsChange,
  SubDomainsChange,
  WebAclSummary,
} from './hosting-types';

/** While a domain or a firewall is still changing, its page polls at this pace. */
export const HOSTING_POLL_MS = 5_000;

const FINAL_DOMAIN_STATUSES = new Set(['AVAILABLE', 'FAILED']);

export const hostingQueryKeys = {
  access: (appId: string) => [...amplifyQueryKeys.app(appId), 'access'] as const,
  notifications: (appId: string) => [...amplifyQueryKeys.app(appId), 'notifications'] as const,
  domains: (appId: string) => [...amplifyQueryKeys.app(appId), 'domains'] as const,
  customHeaders: (appId: string) => [...amplifyQueryKeys.app(appId), 'custom-headers'] as const,
  firewall: (appId: string) => [...amplifyQueryKeys.app(appId), 'firewall'] as const,
  webAcls: (appId: string) => [...amplifyQueryKeys.app(appId), 'web-acls'] as const,
};

export function useAccessControl(appId: string): UseQueryResult<AccessControl, ApiError> {
  return useQuery<AccessControl, ApiError>({
    queryKey: hostingQueryKeys.access(appId),
    queryFn: () => hostingApi.getAccessControl(appId),
  });
}

export function useBuildNotifications(
  appId: string,
): UseQueryResult<BuildNotification[], ApiError> {
  return useQuery<BuildNotification[], ApiError>({
    queryKey: hostingQueryKeys.notifications(appId),
    queryFn: () => hostingApi.listNotifications(appId),
  });
}

export function isDomainSettled(domain: CustomDomain): boolean {
  return FINAL_DOMAIN_STATUSES.has(domain.domainStatus);
}

export function useCustomDomains(appId: string): UseQueryResult<CustomDomain[], ApiError> {
  return useQuery<CustomDomain[], ApiError>({
    queryKey: hostingQueryKeys.domains(appId),
    queryFn: () => hostingApi.listDomains(appId),
    refetchInterval: (query) =>
      query.state.data?.every(isDomainSettled) === false ? HOSTING_POLL_MS : false,
  });
}

export function useCustomHeaders(appId: string): UseQueryResult<CustomHeaders, ApiError> {
  return useQuery<CustomHeaders, ApiError>({
    queryKey: hostingQueryKeys.customHeaders(appId),
    queryFn: () => hostingApi.getCustomHeaders(appId),
  });
}

export function useFirewall(appId: string): UseQueryResult<Firewall, ApiError> {
  return useQuery<Firewall, ApiError>({
    queryKey: hostingQueryKeys.firewall(appId),
    queryFn: () => hostingApi.getFirewall(appId),
    refetchInterval: (query) =>
      query.state.data?.wafStatus === 'ASSOCIATING' ||
      query.state.data?.wafStatus === 'DISASSOCIATING'
        ? HOSTING_POLL_MS
        : false,
  });
}

export function useWebAcls(
  appId: string,
  enabled: boolean,
): UseQueryResult<WebAclSummary[], ApiError> {
  return useQuery<WebAclSummary[], ApiError>({
    queryKey: hostingQueryKeys.webAcls(appId),
    queryFn: () => hostingApi.listWebAcls(appId),
    enabled,
  });
}

/**
 * A mutation of one app's Hosting data that refreshes the app and everything under it. Also after a
 * failure: a form whose save was refused then offers to save over the new state.
 */
function useAppMutation<Result, Input>(
  appId: string,
  mutationFn: (input: Input) => Promise<Result>,
): UseMutationResult<Result, ApiError, Input> {
  const queryClient = useQueryClient();
  return useMutation<Result, ApiError, Input>({
    mutationFn,
    onSettled: () => invalidateAmplifyApp(queryClient, appId),
  });
}

export function useUpdateAccessControl(appId: string) {
  return useAppMutation<AccessControl, AccessControlInput>(appId, (input) =>
    hostingApi.updateAccessControl(appId, input),
  );
}

export function useUpdateNotifications(appId: string) {
  return useAppMutation<BuildNotification[], NotificationsChange>(appId, (input) =>
    hostingApi.updateNotifications(appId, input),
  );
}

export function useCreateDomain(appId: string) {
  return useAppMutation<CustomDomain, CreateDomainInput>(appId, (input) =>
    hostingApi.createDomain(appId, input),
  );
}

export interface UpdateDomainVariables {
  domainName: string;
  change: SubDomainsChange;
}

/** "Manage subdomains": UpdateDomainAssociation, a stub in the emulator today (501). */
export function useUpdateDomain(appId: string) {
  return useAppMutation<CustomDomain, UpdateDomainVariables>(appId, ({ domainName, change }) =>
    hostingApi.updateDomain(appId, domainName, change),
  );
}

export function useDeleteDomain(appId: string) {
  return useAppMutation<void, string>(appId, (domainName) =>
    hostingApi.deleteDomain(appId, domainName),
  );
}

export function useUpdateCustomHeaders(appId: string) {
  return useAppMutation<CustomHeaders, CustomHeadersChange>(appId, (change) =>
    hostingApi.updateCustomHeaders(appId, change),
  );
}

export function useUpdateCache(appId: string) {
  return useAppMutation<AmplifyApp, CacheConfigType>(appId, (cacheConfigType) =>
    hostingApi.updateCache(appId, cacheConfigType),
  );
}

export function useUpdateCustomRules(appId: string) {
  return useAppMutation<AmplifyApp, CustomRulesChange>(appId, (change) =>
    hostingApi.updateCustomRules(appId, change),
  );
}

export function useSaveFirewall(appId: string) {
  return useAppMutation<SavedFirewall, { input: FirewallInput; isNew: boolean }>(
    appId,
    ({ input, isNew }) => hostingApi.saveFirewall(appId, input, isNew),
  );
}

export function useRemoveFirewall(appId: string) {
  return useAppMutation<Pick<SavedFirewall, 'keptIpSets'>, void>(appId, () =>
    hostingApi.removeFirewall(appId),
  );
}
