import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../types';
import { lambdaPaths } from './lambda-paths';

const ApplicationListPage = lazy(async () => ({
  default: (await import('./applications/ApplicationListPage')).ApplicationListPage,
}));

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
const LayerPage = lazy(async () => ({
  default: (await import('./layers/LayerPage')).LayerPage,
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

/** A form for one resource: its crumbs go through the resource, "list > resource > form". */
function resourceFormRoute(
  list: Breadcrumb,
  path: string,
  component: Page,
  resource: (params: RouteParams) => Breadcrumb,
  form: (params: RouteParams) => Breadcrumb,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) => `${form(params).text} | ${resource(params).text} | ${list.text}`,
    breadcrumbs: (params) => [list, resource(params), form(params)],
    closesNavigation: true,
  };
}

/** The ID at the end of an ARN, for crumbs. */
function idFromArn(arn = ''): string {
  return arn.split(/[:/]/).pop() ?? arn;
}

const APPLICATIONS: Breadcrumb = { text: 'Applications', href: lambdaPaths.applications };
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

const capacityProviderCrumb = ({ provider = '' }: RouteParams): Breadcrumb => ({
  text: provider,
  href: lambdaPaths.capacityProvider(provider),
});
const layerCrumb = ({ layer = '' }: RouteParams): Breadcrumb => ({
  text: layer,
  href: lambdaPaths.layer(layer),
});
const eventSourceMappingCrumb = ({ uuid = '' }: RouteParams): Breadcrumb => ({
  text: uuid,
  href: lambdaPaths.eventSourceMapping(uuid),
});
const networkConnectorCrumb = ({ connector = '' }: RouteParams): Breadcrumb => ({
  text: connector,
  href: lambdaPaths.networkConnector(connector),
});
const codeSigningCrumb = ({ arn = '' }: RouteParams): Breadcrumb => ({
  text: idFromArn(arn),
  href: lambdaPaths.codeSigningConfig(arn),
});

/** The resources of the side navigation next to functions. Static segments come before params. */
export const RESOURCE_ROUTES: ServiceRoute[] = [
  listRoute(APPLICATIONS, ApplicationListPage),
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
    capacityProviderCrumb,
  ),
  resourceFormRoute(
    CAPACITY_PROVIDERS,
    lambdaPaths.editCapacityProviderPattern,
    EditCapacityProviderPage,
    capacityProviderCrumb,
    ({ provider = '' }) => ({ text: 'Edit', href: lambdaPaths.editCapacityProvider(provider) }),
  ),
  listRoute(LAYERS, LayerListPage),
  childRoute(
    LAYERS,
    lambdaPaths.createLayer,
    CreateLayerPage,
    () => ({ text: 'Create layer', href: lambdaPaths.createLayer }),
    true,
  ),
  resourceFormRoute(
    LAYERS,
    lambdaPaths.createLayerVersionPattern,
    CreateLayerVersionPage,
    layerCrumb,
    ({ layer = '' }) => ({ text: 'Create version', href: lambdaPaths.createLayerVersion(layer) }),
  ),
  childRoute(LAYERS, lambdaPaths.layerPattern, LayerPage, layerCrumb),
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
    eventSourceMappingCrumb,
  ),
  resourceFormRoute(
    EVENT_SOURCE_MAPPINGS,
    lambdaPaths.editEventSourceMappingPattern,
    EditEventSourceMappingPage,
    eventSourceMappingCrumb,
    ({ uuid = '' }) => ({ text: 'Edit', href: lambdaPaths.editEventSourceMapping(uuid) }),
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
    networkConnectorCrumb,
  ),
  resourceFormRoute(
    NETWORK_CONNECTORS,
    lambdaPaths.editNetworkConnectorPattern,
    EditNetworkConnectorPage,
    networkConnectorCrumb,
    ({ connector = '' }) => ({ text: 'Edit', href: lambdaPaths.editNetworkConnector(connector) }),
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
    codeSigningCrumb,
  ),
  resourceFormRoute(
    CODE_SIGNING,
    lambdaPaths.editCodeSigningConfigPattern,
    EditCodeSigningConfigPage,
    codeSigningCrumb,
    ({ arn = '' }) => ({ text: 'Edit', href: lambdaPaths.editCodeSigningConfig(arn) }),
  ),
];
