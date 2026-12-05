import { agentCorePaths, pathSegment } from '../agentcore-paths';

export const TAB_SEARCH_PARAM = 'tab';

export type BrowserTabId = 'browsers' | 'profiles';
export type GatewayTabId = 'gateways' | 'configuration-bundles';

export const BROWSER_TAB_IDS: readonly BrowserTabId[] = ['browsers', 'profiles'];
export const GATEWAY_TAB_IDS: readonly GatewayTabId[] = ['gateways', 'configuration-bundles'];

/** The built-in tools' ids. */
export const BUILT_IN_BROWSER_ID = 'aws.browser.v1';
export const BUILT_IN_CODE_INTERPRETER_ID = 'aws.codeinterpreter.v1';

function withTab(path: string, tab: string | undefined): string {
  return tab ? `${path}?${TAB_SEARCH_PARAM}=${tab}` : path;
}

const BUNDLES_PATH = `${agentCorePaths.gateways}/configuration-bundles`;

/**
 * The tools area's pages, all under their side navigation page. Static segments ("create",
 * "profiles", "configuration-bundles") are registered before the parameter routes.
 */
export const toolsPaths = {
  browser: (tab?: BrowserTabId) => withTab(agentCorePaths.browser, tab),
  createBrowser: `${agentCorePaths.browser}/create`,
  createProfile: `${agentCorePaths.browser}/profiles/create`,
  browserDetailsPattern: `${agentCorePaths.browser}/:browserId`,
  browserDetails: (id: string) => `${agentCorePaths.browser}/${pathSegment(id)}`,
  codeInterpreter: agentCorePaths.codeInterpreter,
  codeInterpreterDetailsPattern: `${agentCorePaths.codeInterpreter}/:codeInterpreterId`,
  codeInterpreterDetails: (id: string) => `${agentCorePaths.codeInterpreter}/${pathSegment(id)}`,
  gateways: (tab?: GatewayTabId) => withTab(agentCorePaths.gateways, tab),
  createGateway: `${agentCorePaths.gateways}/create`,
  gatewayPattern: `${agentCorePaths.gateways}/:gatewayId`,
  gateway: (id: string) => `${agentCorePaths.gateways}/${pathSegment(id)}`,
  editGatewayPattern: `${agentCorePaths.gateways}/:gatewayId/edit`,
  editGateway: (id: string) => `${agentCorePaths.gateways}/${pathSegment(id)}/edit`,
  addTargetPattern: `${agentCorePaths.gateways}/:gatewayId/targets/create`,
  addTarget: (gatewayId: string) =>
    `${agentCorePaths.gateways}/${pathSegment(gatewayId)}/targets/create`,
  targetPattern: `${agentCorePaths.gateways}/:gatewayId/targets/:targetId`,
  target: (gatewayId: string, targetId: string) =>
    `${agentCorePaths.gateways}/${pathSegment(gatewayId)}/targets/${pathSegment(targetId)}`,
  createBundle: `${BUNDLES_PATH}/create`,
  bundlePattern: `${BUNDLES_PATH}/:bundleId`,
  bundle: (id: string) => `${BUNDLES_PATH}/${pathSegment(id)}`,
};

export function readTab<Tab extends string>(
  searchParams: URLSearchParams,
  tabs: readonly Tab[],
): Tab {
  const tab = searchParams.get(TAB_SEARCH_PARAM);
  return tabs.find((candidate) => candidate === tab) ?? (tabs[0] as Tab);
}
