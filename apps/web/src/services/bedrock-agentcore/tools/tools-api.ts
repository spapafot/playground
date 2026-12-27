import { request } from '../../../api/client';
import { AGENTCORE_API_PATH } from '../agentcore-api';
import { pathSegment } from '../agentcore-paths';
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
  CreateBrowserProfileInput,
  CreateConfigurationBundleInput,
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

/** The API paths of the tools area, also used by the page tests. */
export const toolsApiPaths = {
  browsers: `${AGENTCORE_API_PATH}/browsers`,
  browser: (id: string) => `${AGENTCORE_API_PATH}/browsers/${pathSegment(id)}`,
  browserProfiles: `${AGENTCORE_API_PATH}/browser-profiles`,
  browserProfile: (id: string) => `${AGENTCORE_API_PATH}/browser-profiles/${pathSegment(id)}`,
  codeInterpreter: (id: string) => `${AGENTCORE_API_PATH}/code-interpreters/${pathSegment(id)}`,
  gateways: `${AGENTCORE_API_PATH}/gateways`,
  gateway: (id: string) => `${AGENTCORE_API_PATH}/gateways/${pathSegment(id)}`,
  targets: (gatewayId: string) =>
    `${AGENTCORE_API_PATH}/gateways/${pathSegment(gatewayId)}/targets`,
  target: (gatewayId: string, targetId: string) =>
    `${AGENTCORE_API_PATH}/gateways/${pathSegment(gatewayId)}/targets/${pathSegment(targetId)}`,
  synchronize: (gatewayId: string) =>
    `${AGENTCORE_API_PATH}/gateways/${pathSegment(gatewayId)}/synchronize`,
  bundles: `${AGENTCORE_API_PATH}/configuration-bundles`,
  bundle: (id: string) => `${AGENTCORE_API_PATH}/configuration-bundles/${pathSegment(id)}`,
  bundleVersions: (id: string) =>
    `${AGENTCORE_API_PATH}/configuration-bundles/${pathSegment(id)}/versions`,
  bundleVersion: (id: string, versionId: string) =>
    `${AGENTCORE_API_PATH}/configuration-bundles/${pathSegment(id)}/versions/${pathSegment(versionId)}`,
};

export async function listBrowsers(): Promise<BrowserSummary[]> {
  return (await request<{ browsers: BrowserSummary[] }>(toolsApiPaths.browsers)).browsers;
}

export async function getBrowser(id: string): Promise<Browser> {
  return (await request<{ browser: Browser }>(toolsApiPaths.browser(id))).browser;
}

export async function createBrowser(input: CreateBrowserInput): Promise<Browser> {
  return (
    await request<{ browser: Browser }>(toolsApiPaths.browsers, { method: 'POST', body: input })
  ).browser;
}

export async function deleteBrowser(id: string): Promise<void> {
  await request(toolsApiPaths.browser(id), { method: 'DELETE' });
}

export async function listBrowserProfiles(): Promise<BrowserProfile[]> {
  return (await request<{ browserProfiles: BrowserProfile[] }>(toolsApiPaths.browserProfiles))
    .browserProfiles;
}

export async function getBrowserProfile(id: string): Promise<BrowserProfile> {
  return (await request<{ browserProfile: BrowserProfile }>(toolsApiPaths.browserProfile(id)))
    .browserProfile;
}

export async function createBrowserProfile(
  input: CreateBrowserProfileInput,
): Promise<BrowserProfile> {
  return (
    await request<{ browserProfile: BrowserProfile }>(toolsApiPaths.browserProfiles, {
      method: 'POST',
      body: input,
    })
  ).browserProfile;
}

export async function deleteBrowserProfile(id: string): Promise<void> {
  await request(toolsApiPaths.browserProfile(id), { method: 'DELETE' });
}

export async function getCodeInterpreter(id: string): Promise<CodeInterpreter> {
  return (await request<{ codeInterpreter: CodeInterpreter }>(toolsApiPaths.codeInterpreter(id)))
    .codeInterpreter;
}

export async function listGateways(): Promise<GatewaySummary[]> {
  return (await request<{ gateways: GatewaySummary[] }>(toolsApiPaths.gateways)).gateways;
}

export async function getGateway(id: string): Promise<Gateway> {
  return (await request<{ gateway: Gateway }>(toolsApiPaths.gateway(id))).gateway;
}

export async function createGateway(input: CreateGatewayInput): Promise<Gateway> {
  return (
    await request<{ gateway: Gateway }>(toolsApiPaths.gateways, { method: 'POST', body: input })
  ).gateway;
}

export async function updateGateway(id: string, input: UpdateGatewayInput): Promise<Gateway> {
  return (
    await request<{ gateway: Gateway }>(toolsApiPaths.gateway(id), { method: 'PATCH', body: input })
  ).gateway;
}

export async function deleteGateway(id: string): Promise<void> {
  await request(toolsApiPaths.gateway(id), { method: 'DELETE' });
}

export async function listTargets(gatewayId: string): Promise<TargetSummary[]> {
  return (await request<{ targets: TargetSummary[] }>(toolsApiPaths.targets(gatewayId))).targets;
}

export async function getTarget(gatewayId: string, targetId: string): Promise<Target> {
  return (await request<{ target: Target }>(toolsApiPaths.target(gatewayId, targetId))).target;
}

export async function createTarget(gatewayId: string, input: CreateTargetInput): Promise<Target> {
  return (
    await request<{ target: Target }>(toolsApiPaths.targets(gatewayId), {
      method: 'POST',
      body: input,
    })
  ).target;
}

export async function updateTarget(
  gatewayId: string,
  targetId: string,
  input: UpdateTargetInput,
): Promise<Target> {
  const options = { method: 'PATCH', body: input } as const;
  return (await request<{ target: Target }>(toolsApiPaths.target(gatewayId, targetId), options))
    .target;
}

export async function deleteTarget(gatewayId: string, targetId: string): Promise<void> {
  await request(toolsApiPaths.target(gatewayId, targetId), { method: 'DELETE' });
}

export async function synchronizeTarget(gatewayId: string, targetId: string): Promise<Target> {
  return (
    await request<{ target: Target }>(toolsApiPaths.synchronize(gatewayId), {
      method: 'POST',
      body: { targetId },
    })
  ).target;
}

export async function listConfigurationBundles(): Promise<ConfigurationBundleSummary[]> {
  return (
    await request<{ configurationBundles: ConfigurationBundleSummary[] }>(toolsApiPaths.bundles)
  ).configurationBundles;
}

export async function getConfigurationBundle(id: string): Promise<ConfigurationBundle> {
  return (await request<{ configurationBundle: ConfigurationBundle }>(toolsApiPaths.bundle(id)))
    .configurationBundle;
}

export async function getConfigurationBundleVersion(
  id: string,
  versionId: string,
): Promise<ConfigurationBundleVersion> {
  return (
    await request<{ version: ConfigurationBundleVersion }>(
      toolsApiPaths.bundleVersion(id, versionId),
    )
  ).version;
}

export async function createConfigurationBundle(
  input: CreateConfigurationBundleInput,
): Promise<ConfigurationBundle> {
  return (
    await request<{ configurationBundle: ConfigurationBundle }>(toolsApiPaths.bundles, {
      method: 'POST',
      body: input,
    })
  ).configurationBundle;
}

export async function deleteConfigurationBundle(id: string): Promise<void> {
  await request(toolsApiPaths.bundle(id), { method: 'DELETE' });
}

export async function updateConfigurationBundle(
  id: string,
  input: UpdateConfigurationBundleInput,
): Promise<ConfigurationBundle> {
  const options = { method: 'PATCH', body: input } as const;
  return (
    await request<{ configurationBundle: ConfigurationBundle }>(toolsApiPaths.bundle(id), options)
  ).configurationBundle;
}

export async function listConfigurationBundleVersions(id: string): Promise<BundleVersionSummary[]> {
  return (await request<{ versions: BundleVersionSummary[] }>(toolsApiPaths.bundleVersions(id)))
    .versions;
}
