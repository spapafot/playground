import { useQuery, type UseQueryResult } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import { agentCoreKeys, useAgentCoreMutation } from '../agentcore-queries';
import {
  saveWithOptionalRole,
  saveWithRole,
  type WithOptionalRole,
  type WithRole,
} from '../components/service-role';
import {
  createBrowser,
  createBrowserProfile,
  createConfigurationBundle,
  createGateway,
  createTarget,
  deleteBrowser,
  deleteBrowserProfile,
  deleteConfigurationBundle,
  deleteGateway,
  deleteTarget,
  getBrowser,
  getBrowserProfile,
  getCodeInterpreter,
  getConfigurationBundle,
  getConfigurationBundleVersion,
  getGateway,
  getTarget,
  listBrowserProfiles,
  listBrowsers,
  listConfigurationBundles,
  listConfigurationBundleVersions,
  listGateways,
  listTargets,
  synchronizeTarget,
  updateConfigurationBundle,
  updateGateway,
  updateTarget,
} from './tools-api';
import { isSettling } from './tools-format';
import type {
  Browser,
  BrowserProfile,
  BrowserSummary,
  BundleVersionSummary,
  CodeInterpreter,
  ConfigurationBundle,
  ConfigurationBundleSummary,
  ConfigurationBundleVersion,
  CreateBrowserInput,
  CreateGatewayInput,
  CreateTargetInput,
  Gateway,
  GatewaySummary,
  Target,
  TargetSummary,
  UpdateConfigurationBundleInput,
  UpdateGatewayInput,
  UpdateTargetInput,
} from './tools-types';

/** Gateways and targets settle within a second or two in the emulator. */
const SETTLING_REFRESH_MS = 2000;

const BROWSERS_KEY = agentCoreKeys.area('browsers');
const PROFILES_KEY = agentCoreKeys.area('browser-profiles');
const GATEWAYS_KEY = agentCoreKeys.area('gateways');
const BUNDLES_KEY = agentCoreKeys.area('configuration-bundles');

export const toolsKeys = {
  browsers: BROWSERS_KEY,
  browserList: [...BROWSERS_KEY, 'list'] as const,
  browser: (id: string) => agentCoreKeys.resource('browsers', id),
  profiles: PROFILES_KEY,
  profileList: [...PROFILES_KEY, 'list'] as const,
  profile: (id: string) => [...PROFILES_KEY, id] as const,
  codeInterpreter: (id: string) => agentCoreKeys.resource('code-interpreters', id),
  gateways: GATEWAYS_KEY,
  gatewayList: [...GATEWAYS_KEY, 'list'] as const,
  gateway: (id: string) => agentCoreKeys.resource('gateways', id),
  targets: (gatewayId: string) =>
    [...agentCoreKeys.resource('gateways', gatewayId), 'targets'] as const,
  target: (gatewayId: string, targetId: string) =>
    [...agentCoreKeys.resource('gateways', gatewayId), 'targets', targetId] as const,
  bundles: BUNDLES_KEY,
  bundleList: [...BUNDLES_KEY, 'list'] as const,
  bundle: (id: string) => agentCoreKeys.resource('configuration-bundles', id),
  bundleVersions: (id: string) =>
    [...agentCoreKeys.resource('configuration-bundles', id), 'versions'] as const,
  bundleVersion: (id: string, versionId: string) =>
    [...agentCoreKeys.resource('configuration-bundles', id), 'versions', versionId] as const,
};

function refreshWhileSettling<Item extends { status: string | null }>(
  items: readonly Item[] | undefined,
): number | false {
  return (items ?? []).some((item) => isSettling(item.status)) ? SETTLING_REFRESH_MS : false;
}

export function useBrowsers(): UseQueryResult<BrowserSummary[], ApiError> {
  return useQuery<BrowserSummary[], ApiError>({
    queryKey: toolsKeys.browserList,
    queryFn: listBrowsers,
  });
}

export function useBrowser(id: string): UseQueryResult<Browser, ApiError> {
  return useQuery<Browser, ApiError>({
    queryKey: toolsKeys.browser(id),
    queryFn: () => getBrowser(id),
  });
}

export function useCreateBrowser() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<CreateBrowserInput, 'executionRoleArn'>) =>
      saveWithOptionalRole(
        role,
        (executionRoleArn) => createBrowser({ ...input, executionRoleArn }),
        { recordingS3Uri: input.recordingS3Uri },
      ),
    () => [BROWSERS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useDeleteBrowser() {
  return useAgentCoreMutation(
    deleteBrowser,
    () => [BROWSERS_KEY],
    (id: string) => [toolsKeys.browser(id)],
  );
}

export function useBrowserProfiles(): UseQueryResult<BrowserProfile[], ApiError> {
  return useQuery<BrowserProfile[], ApiError>({
    queryKey: toolsKeys.profileList,
    queryFn: listBrowserProfiles,
    refetchInterval: (query) => refreshWhileSettling(query.state.data),
  });
}

export function useBrowserProfile(id: string): UseQueryResult<BrowserProfile, ApiError> {
  return useQuery<BrowserProfile, ApiError>({
    queryKey: toolsKeys.profile(id),
    queryFn: () => getBrowserProfile(id),
    refetchInterval: (query) => refreshWhileSettling(query.state.data && [query.state.data]),
  });
}

export function useCreateBrowserProfile() {
  return useAgentCoreMutation(createBrowserProfile, () => [PROFILES_KEY]);
}

export function useDeleteBrowserProfile() {
  return useAgentCoreMutation(
    deleteBrowserProfile,
    () => [PROFILES_KEY],
    (id: string) => [toolsKeys.profile(id)],
  );
}

export function useCodeInterpreter(id: string): UseQueryResult<CodeInterpreter, ApiError> {
  return useQuery<CodeInterpreter, ApiError>({
    queryKey: toolsKeys.codeInterpreter(id),
    queryFn: () => getCodeInterpreter(id),
  });
}

export function useGateways(): UseQueryResult<GatewaySummary[], ApiError> {
  return useQuery<GatewaySummary[], ApiError>({
    queryKey: toolsKeys.gatewayList,
    queryFn: listGateways,
    refetchInterval: (query) => refreshWhileSettling(query.state.data),
  });
}

/** An empty ID reads nothing, for a dialog in which no gateway is chosen yet. */
export function useGateway(id: string): UseQueryResult<Gateway, ApiError> {
  return useQuery<Gateway, ApiError>({
    queryKey: toolsKeys.gateway(id),
    queryFn: () => getGateway(id),
    enabled: id !== '',
    refetchInterval: (query) =>
      isSettling(query.state.data?.status ?? null) ? SETTLING_REFRESH_MS : false,
  });
}

/** A new role shows up in the service role picker of every AgentCore form. */
export function useCreateGateway() {
  return useAgentCoreMutation(
    ({ role, ...input }: WithRole<CreateGatewayInput>) =>
      saveWithRole(role, (roleArn) => createGateway({ ...input, roleArn })),
    () => [GATEWAYS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useUpdateGateway(id: string) {
  return useAgentCoreMutation(
    ({ role, ...input }: WithOptionalRole<UpdateGatewayInput>) =>
      saveWithOptionalRole(role, (roleArn) => updateGateway(id, { ...input, roleArn })),
    () => [GATEWAYS_KEY, agentCoreKeys.serviceRoles],
  );
}

export function useDeleteGateway() {
  return useAgentCoreMutation(
    deleteGateway,
    () => [GATEWAYS_KEY],
    (id: string) => [toolsKeys.gateway(id)],
  );
}

export function useTargets(
  gatewayId: string,
  enabled = true,
): UseQueryResult<TargetSummary[], ApiError> {
  return useQuery<TargetSummary[], ApiError>({
    queryKey: toolsKeys.targets(gatewayId),
    queryFn: () => listTargets(gatewayId),
    enabled,
    refetchInterval: (query) => refreshWhileSettling(query.state.data),
  });
}

export function useTarget(gatewayId: string, targetId: string): UseQueryResult<Target, ApiError> {
  return useQuery<Target, ApiError>({
    queryKey: toolsKeys.target(gatewayId, targetId),
    queryFn: () => getTarget(gatewayId, targetId),
    refetchInterval: (query) =>
      isSettling(query.state.data?.status ?? null) ? SETTLING_REFRESH_MS : false,
  });
}

export function useCreateTarget(gatewayId: string) {
  return useAgentCoreMutation(
    (input: CreateTargetInput) => createTarget(gatewayId, input),
    () => [toolsKeys.targets(gatewayId)],
  );
}

export function useUpdateTarget(gatewayId: string, targetId: string) {
  return useAgentCoreMutation(
    (input: UpdateTargetInput) => updateTarget(gatewayId, targetId, input),
    () => [toolsKeys.targets(gatewayId)],
  );
}

export function useDeleteTarget(gatewayId: string) {
  return useAgentCoreMutation(
    (targetId: string) => deleteTarget(gatewayId, targetId),
    () => [toolsKeys.targets(gatewayId)],
    (targetId: string) => [toolsKeys.target(gatewayId, targetId)],
  );
}

export function useSynchronizeTarget(gatewayId: string) {
  return useAgentCoreMutation(
    (targetId: string) => synchronizeTarget(gatewayId, targetId),
    () => [toolsKeys.gateway(gatewayId)],
  );
}

export function useConfigurationBundles(): UseQueryResult<ConfigurationBundleSummary[], ApiError> {
  return useQuery<ConfigurationBundleSummary[], ApiError>({
    queryKey: toolsKeys.bundleList,
    queryFn: listConfigurationBundles,
  });
}

export function useConfigurationBundle(id: string): UseQueryResult<ConfigurationBundle, ApiError> {
  return useQuery<ConfigurationBundle, ApiError>({
    queryKey: toolsKeys.bundle(id),
    queryFn: () => getConfigurationBundle(id),
  });
}

export function useConfigurationBundleVersion(
  id: string,
  versionId: string,
): UseQueryResult<ConfigurationBundleVersion, ApiError> {
  return useQuery<ConfigurationBundleVersion, ApiError>({
    queryKey: toolsKeys.bundleVersion(id, versionId),
    queryFn: () => getConfigurationBundleVersion(id, versionId),
  });
}

/** The service lists the oldest version first. */
function newestFirst(versions: BundleVersionSummary[]): BundleVersionSummary[] {
  return [...versions].sort((first, second) =>
    (second.versionCreatedAt ?? '').localeCompare(first.versionCreatedAt ?? ''),
  );
}

/** An empty ID reads nothing, for a form in which no bundle is chosen yet. */
export function useConfigurationBundleVersions(
  id: string,
): UseQueryResult<BundleVersionSummary[], ApiError> {
  return useQuery<BundleVersionSummary[], ApiError>({
    queryKey: toolsKeys.bundleVersions(id),
    queryFn: () => listConfigurationBundleVersions(id),
    select: newestFirst,
    enabled: id !== '',
  });
}

export function useUpdateConfigurationBundle(id: string) {
  return useAgentCoreMutation(
    (input: UpdateConfigurationBundleInput) => updateConfigurationBundle(id, input),
    () => [BUNDLES_KEY],
  );
}

export function useCreateConfigurationBundle() {
  return useAgentCoreMutation(createConfigurationBundle, () => [BUNDLES_KEY]);
}

export function useDeleteConfigurationBundle() {
  return useAgentCoreMutation(
    deleteConfigurationBundle,
    () => [BUNDLES_KEY],
    (id: string) => [toolsKeys.bundle(id)],
  );
}
