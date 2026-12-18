import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import { lambdaPaths } from './lambda-paths';

const CapacityProviderListPage = lazy(async () => ({
  default: (await import('./capacity-providers/CapacityProviderListPage')).CapacityProviderListPage,
}));
const CapacityProviderDetailPage = lazy(async () => ({
  default: (await import('./capacity-providers/CapacityProviderDetailPage'))
    .CapacityProviderDetailPage,
}));
const CreateCapacityProviderPage = lazy(async () => ({
  default: (await import('./capacity-providers/CreateCapacityProviderPage'))
    .CreateCapacityProviderPage,
}));
const EditCapacityProviderPage = lazy(async () => ({
  default: (await import('./capacity-providers/EditCapacityProviderPage')).EditCapacityProviderPage,
}));

const CodeSigningConfigListPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigListPage')).CodeSigningConfigListPage,
}));
const CodeSigningConfigDetailPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigDetailPage')).CodeSigningConfigDetailPage,
}));
const CreateCodeSigningConfigPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigFormPages')).CreateCodeSigningConfigPage,
}));
const EditCodeSigningConfigPage = lazy(async () => ({
  default: (await import('./code-signing/CodeSigningConfigFormPages')).EditCodeSigningConfigPage,
}));

const NetworkConnectorListPage = lazy(async () => ({
  default: (await import('./network-connectors/NetworkConnectorListPage')).NetworkConnectorListPage,
}));
const NetworkConnectorDetailPage = lazy(async () => ({
  default: (await import('./network-connectors/NetworkConnectorDetailPage'))
    .NetworkConnectorDetailPage,
}));
const CreateNetworkConnectorPage = lazy(async () => ({
  default: (await import('./network-connectors/CreateNetworkConnectorPage'))
    .CreateNetworkConnectorPage,
}));
const EditNetworkConnectorPage = lazy(async () => ({
  default: (await import('./network-connectors/EditNetworkConnectorPage')).EditNetworkConnectorPage,
}));

const LayerListPage = lazy(async () => ({
  default: (await import('./layers/LayerListPage')).LayerListPage,
}));
const LayerVersionPage = lazy(async () => ({
  default: (await import('./layers/LayerVersionPage')).LayerVersionPage,
}));
const CreateLayerPage = lazy(async () => ({
  default: (await import('./layers/PublishLayerPages')).CreateLayerPage,
}));
const CreateLayerVersionPage = lazy(async () => ({
  default: (await import('./layers/PublishLayerPages')).CreateLayerVersionPage,
}));

const EventSourceMappingListPage = lazy(async () => ({
  default: (await import('./triggers/EventSourceMappingPages')).EventSourceMappingListPage,
}));
const EventSourceMappingPage = lazy(async () => ({
  default: (await import('./triggers/EventSourceMappingPages')).EventSourceMappingPage,
}));
const CreateEventSourceMappingPage = lazy(async () => ({
  default: (await import('./triggers/CreateEventSourceMappingPage')).CreateEventSourceMappingPage,
}));
const EditEventSourceMappingPage = lazy(async () => ({
  default: (await import('./triggers/EditTriggerPages')).EditEventSourceMappingPage,
}));

type Page = LazyExoticComponent<ComponentType>;

function listRoute(crumb: Breadcrumb, component: Page): ServiceRoute {
  return {
    path: crumb.href,
    component,
    pageTitle: () => crumb.text,
    breadcrumbs: () => [crumb],
  };
}

/** A page under a list: its title and crumb come from the route's params. */
function childRoute(
  list: Breadcrumb,
  path: string,
  component: Page,
  crumb: (params: RouteParams) => Breadcrumb,
  closesNavigation = false,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${crumb(params).text} | ${list.text}`,
    breadcrumbs: (params) => [list, crumb(params)],
    closesNavigation,
  };
}

/** The ID at the end of an ARN, for crumbs. */
function idFromArn(arn = ''): string {
  return arn.split(/[:/]/).pop() ?? arn;
}

const CAPACITY_PROVIDERS: Breadcrumb = {
  text: 'Capacity providers',
  href: lambdaPaths.capacityProviders,
};
const LAYERS: Breadcrumb = { text: 'Layers', href: lambdaPaths.layers };
const EVENT_SOURCE_MAPPINGS: Breadcrumb = {
  text: 'Event source mappings',
  href: lambdaPaths.eventSourceMappings,
};
const NETWORK_CONNECTORS: Breadcrumb = {
  text: 'Network connectors',
  href: lambdaPaths.networkConnectors,
};
const CODE_SIGNING: Breadcrumb = {
  text: 'Code signing configurations',
  href: lambdaPaths.codeSigningConfigs,
};

/** The resources of the side navigation next to functions. Static segments come before params. */
export const RESOURCE_ROUTES: ServiceRoute[] = [
  listRoute(CAPACITY_PROVIDERS, CapacityProviderListPage),
  childRoute(
    CAPACITY_PROVIDERS,
    lambdaPaths.createCapacityProvider,
    CreateCapacityProviderPage,
    () => ({ text: 'Create capacity provider', href: lambdaPaths.createCapacityProvider }),
    true,
  ),
  childRoute(
    CAPACITY_PROVIDERS,
    lambdaPaths.capacityProviderPattern,
    CapacityProviderDetailPage,
    ({ provider = '' }) => ({ text: provider, href: lambdaPaths.capacityProvider(provider) }),
  ),
  childRoute(
    CAPACITY_PROVIDERS,
    lambdaPaths.editCapacityProviderPattern,
    EditCapacityProviderPage,
    ({ provider = '' }) => ({
      text: `Edit ${provider}`,
      href: lambdaPaths.editCapacityProvider(provider),
    }),
    true,
  ),
  listRoute(LAYERS, LayerListPage),
  childRoute(
    LAYERS,
    lambdaPaths.createLayer,
    CreateLayerPage,
    () => ({ text: 'Create layer', href: lambdaPaths.createLayer }),
    true,
  ),
  childRoute(
    LAYERS,
    lambdaPaths.createLayerVersionPattern,
    CreateLayerVersionPage,
    ({ layer = '' }) => ({
      text: `Create version of ${layer}`,
      href: lambdaPaths.createLayerVersion(layer),
    }),
    true,
  ),
  childRoute(
    LAYERS,
    lambdaPaths.layerVersionPattern,
    LayerVersionPage,
    ({ layer = '', version = '' }) => ({
      text: `${layer} - version ${version}`,
      href: lambdaPaths.layerVersion(layer, Number(version)),
    }),
  ),
  listRoute(EVENT_SOURCE_MAPPINGS, EventSourceMappingListPage),
  childRoute(
    EVENT_SOURCE_MAPPINGS,
    lambdaPaths.createEventSourceMapping,
    CreateEventSourceMappingPage,
    () => ({
      text: 'Create event source mapping',
      href: lambdaPaths.createEventSourceMapping,
    }),
    true,
  ),
  childRoute(
    EVENT_SOURCE_MAPPINGS,
    lambdaPaths.eventSourceMappingPattern,
    EventSourceMappingPage,
    ({ uuid = '' }) => ({ text: uuid, href: lambdaPaths.eventSourceMapping(uuid) }),
  ),
  childRoute(
    EVENT_SOURCE_MAPPINGS,
    lambdaPaths.editEventSourceMappingPattern,
    EditEventSourceMappingPage,
    ({ uuid = '' }) => ({ text: `Edit ${uuid}`, href: lambdaPaths.editEventSourceMapping(uuid) }),
    true,
  ),
  listRoute(NETWORK_CONNECTORS, NetworkConnectorListPage),
  childRoute(
    NETWORK_CONNECTORS,
    lambdaPaths.createNetworkConnector,
    CreateNetworkConnectorPage,
    () => ({ text: 'Create network connector', href: lambdaPaths.createNetworkConnector }),
    true,
  ),
  childRoute(
    NETWORK_CONNECTORS,
    lambdaPaths.networkConnectorPattern,
    NetworkConnectorDetailPage,
    ({ connector = '' }) => ({ text: connector, href: lambdaPaths.networkConnector(connector) }),
  ),
  childRoute(
    NETWORK_CONNECTORS,
    lambdaPaths.editNetworkConnectorPattern,
    EditNetworkConnectorPage,
    ({ connector = '' }) => ({
      text: `Edit ${connector}`,
      href: lambdaPaths.editNetworkConnector(connector),
    }),
    true,
  ),
  listRoute(CODE_SIGNING, CodeSigningConfigListPage),
  childRoute(
    CODE_SIGNING,
    lambdaPaths.createCodeSigningConfig,
    CreateCodeSigningConfigPage,
    () => ({
      text: 'Create code signing configuration',
      href: lambdaPaths.createCodeSigningConfig,
    }),
    true,
  ),
  childRoute(
    CODE_SIGNING,
    lambdaPaths.codeSigningConfigPattern,
    CodeSigningConfigDetailPage,
    ({ arn = '' }) => ({ text: idFromArn(arn), href: lambdaPaths.codeSigningConfig(arn) }),
  ),
  childRoute(
    CODE_SIGNING,
    lambdaPaths.editCodeSigningConfigPattern,
    EditCodeSigningConfigPage,
    ({ arn = '' }) => ({
      text: `Edit ${idFromArn(arn)}`,
      href: lambdaPaths.editCodeSigningConfig(arn),
    }),
    true,
  ),
];
