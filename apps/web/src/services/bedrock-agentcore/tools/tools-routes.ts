import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { agentCorePageRoute } from '../agentcore-route-helpers';
import {
  BrowserBreadcrumbs,
  BundleBreadcrumbs,
  CodeInterpreterBreadcrumbs,
  GatewayBreadcrumbs,
  ProfileBreadcrumbs,
  TargetBreadcrumbs,
} from './components/ToolsBreadcrumbs';
import { toolsPaths } from './tools-paths';

const BrowserPage = lazy(async () => ({
  default: (await import('./browser/BrowserPage')).BrowserPage,
}));
const CreateBrowserPage = lazy(async () => ({
  default: (await import('./browser/CreateBrowserPage')).CreateBrowserPage,
}));
const CreateProfilePage = lazy(async () => ({
  default: (await import('./browser/CreateProfilePage')).CreateProfilePage,
}));
const ProfileDetailsPage = lazy(async () => ({
  default: (await import('./browser/ProfileDetailsPage')).ProfileDetailsPage,
}));
const BrowserDetailsPage = lazy(async () => ({
  default: (await import('./browser/BrowserDetailsPage')).BrowserDetailsPage,
}));
const CodeInterpreterPage = lazy(async () => ({
  default: (await import('./code-interpreter/CodeInterpreterPage')).CodeInterpreterPage,
}));
const CodeInterpreterDetailsPage = lazy(async () => ({
  default: (await import('./code-interpreter/CodeInterpreterDetailsPage'))
    .CodeInterpreterDetailsPage,
}));
const CodeSessionPage = lazy(async () => ({
  default: (await import('../tool-sessions/CodeSessionPage')).CodeSessionPage,
}));
const GatewaysPage = lazy(async () => ({
  default: (await import('./gateways/GatewaysPage')).GatewaysPage,
}));
const CreateGatewayPage = lazy(async () => ({
  default: (await import('./gateways/CreateGatewayPage')).CreateGatewayPage,
}));
const EditGatewayPage = lazy(async () => ({
  default: (await import('./gateways/EditGatewayPage')).EditGatewayPage,
}));
const GatewayDetailsPage = lazy(async () => ({
  default: (await import('./gateways/GatewayDetailsPage')).GatewayDetailsPage,
}));
const AddTargetPage = lazy(async () => ({
  default: (await import('./gateways/AddTargetPage')).AddTargetPage,
}));
const EditTargetPage = lazy(async () => ({
  default: (await import('./gateways/EditTargetPage')).EditTargetPage,
}));
const TargetDetailsPage = lazy(async () => ({
  default: (await import('./gateways/TargetDetailsPage')).TargetDetailsPage,
}));
const CreateConfigurationBundlePage = lazy(async () => ({
  default: (await import('./bundles/CreateConfigurationBundlePage')).CreateConfigurationBundlePage,
}));
const ConfigurationBundleDetailsPage = lazy(async () => ({
  default: (await import('./bundles/ConfigurationBundleDetailsPage'))
    .ConfigurationBundleDetailsPage,
}));
const EditConfigurationBundlePage = lazy(async () => ({
  default: (await import('./bundles/EditConfigurationBundlePage')).EditConfigurationBundlePage,
}));
const BundleVersionPage = lazy(async () => ({
  default: (await import('./bundles/BundleVersionPage')).BundleVersionPage,
}));

const BROWSER_CRUMB: Breadcrumb = { text: 'Browser', href: agentCorePaths.browser };
const PROFILES_CRUMB: Breadcrumb = { text: 'Browser', href: toolsPaths.browser('profiles') };
const CODE_INTERPRETER_CRUMB: Breadcrumb = {
  text: 'Code Interpreter',
  href: agentCorePaths.codeInterpreter,
};
const GATEWAYS_CRUMB: Breadcrumb = { text: 'Gateways', href: agentCorePaths.gateways };
const BUNDLES_CRUMBS: readonly Breadcrumb[] = [
  GATEWAYS_CRUMB,
  { text: 'Configuration bundles', href: toolsPaths.gateways('configuration-bundles') },
];

function param(params: RouteParams, name: string): string {
  return params[name] ?? '';
}

/** Form pages: the crumbs of the list, then the action; the side navigation starts closed. */
function formRoute(options: {
  path: string;
  component: ServiceRoute['component'];
  title: string;
  listCrumbs: readonly Breadcrumb[];
}): ServiceRoute {
  return {
    path: options.path,
    component: options.component,
    pageTitle: () => options.title,
    breadcrumbs: () => [...options.listCrumbs, { text: options.title, href: options.path }],
    closesNavigation: true,
  };
}

function bundleCrumb(params: RouteParams): Breadcrumb {
  const bundleId = param(params, 'bundleId');
  return { text: bundleId, href: toolsPaths.bundle(bundleId) };
}

function gatewayCrumb(params: RouteParams): Breadcrumb {
  const gatewayId = param(params, 'gatewayId');
  return { text: gatewayId, href: toolsPaths.gateway(gatewayId) };
}

/**
 * Browser (with profiles), Code Interpreter, and Gateways (with targets and configuration
 * bundles). Static segments come before the parameter routes.
 */
export const toolsRoutes: ServiceRoute[] = [
  agentCorePageRoute({ path: agentCorePaths.browser, component: BrowserPage, title: 'Browser' }),
  formRoute({
    path: toolsPaths.createBrowser,
    component: CreateBrowserPage,
    title: 'Create browser',
    listCrumbs: [BROWSER_CRUMB],
  }),
  formRoute({
    path: toolsPaths.createProfile,
    component: CreateProfilePage,
    title: 'Create profile',
    listCrumbs: [PROFILES_CRUMB],
  }),
  {
    path: toolsPaths.profilePattern,
    component: ProfileDetailsPage,
    pageTitle: (params) => param(params, 'profileId'),
    breadcrumbs: (params) => [
      PROFILES_CRUMB,
      {
        text: param(params, 'profileId'),
        href: toolsPaths.profile(param(params, 'profileId')),
      },
    ],
    breadcrumbGroup: ProfileBreadcrumbs,
  },
  {
    path: toolsPaths.browserDetailsPattern,
    component: BrowserDetailsPage,
    pageTitle: (params) => param(params, 'browserId'),
    breadcrumbs: (params) => [
      BROWSER_CRUMB,
      {
        text: param(params, 'browserId'),
        href: toolsPaths.browserDetails(param(params, 'browserId')),
      },
    ],
    breadcrumbGroup: BrowserBreadcrumbs,
  },
  agentCorePageRoute({
    path: agentCorePaths.codeInterpreter,
    component: CodeInterpreterPage,
    title: 'Code Interpreter',
  }),
  {
    path: toolsPaths.codeInterpreterDetailsPattern,
    component: CodeInterpreterDetailsPage,
    pageTitle: (params) => param(params, 'codeInterpreterId'),
    breadcrumbs: (params) => [
      CODE_INTERPRETER_CRUMB,
      {
        text: param(params, 'codeInterpreterId'),
        href: toolsPaths.codeInterpreterDetails(param(params, 'codeInterpreterId')),
      },
    ],
    breadcrumbGroup: CodeInterpreterBreadcrumbs,
  },
  {
    path: toolsPaths.codeSessionPattern,
    component: CodeSessionPage,
    pageTitle: (params) => param(params, 'sessionId'),
    breadcrumbs: (params) => {
      const codeInterpreterId = param(params, 'codeInterpreterId');
      const sessionId = param(params, 'sessionId');
      return [
        CODE_INTERPRETER_CRUMB,
        { text: codeInterpreterId, href: toolsPaths.codeInterpreterDetails(codeInterpreterId) },
        { text: sessionId, href: toolsPaths.codeSession(codeInterpreterId, sessionId) },
      ];
    },
    breadcrumbGroup: CodeInterpreterBreadcrumbs,
  },
  agentCorePageRoute({ path: agentCorePaths.gateways, component: GatewaysPage, title: 'Gateways' }),
  formRoute({
    path: toolsPaths.createGateway,
    component: CreateGatewayPage,
    title: 'Create gateway',
    listCrumbs: [GATEWAYS_CRUMB],
  }),
  formRoute({
    path: toolsPaths.createBundle,
    component: CreateConfigurationBundlePage,
    title: 'Create configuration bundle',
    listCrumbs: BUNDLES_CRUMBS,
  }),
  {
    path: toolsPaths.bundlePattern,
    component: ConfigurationBundleDetailsPage,
    pageTitle: (params) => param(params, 'bundleId'),
    breadcrumbs: (params) => [...BUNDLES_CRUMBS, bundleCrumb(params)],
    breadcrumbGroup: BundleBreadcrumbs,
  },
  {
    path: toolsPaths.editBundlePattern,
    component: EditConfigurationBundlePage,
    pageTitle: () => 'Edit configuration bundle',
    breadcrumbs: (params) => [
      ...BUNDLES_CRUMBS,
      bundleCrumb(params),
      { text: 'Edit', href: toolsPaths.editBundle(param(params, 'bundleId')) },
    ],
    breadcrumbGroup: BundleBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: toolsPaths.bundleVersionPattern,
    component: BundleVersionPage,
    pageTitle: (params) => param(params, 'versionId'),
    breadcrumbs: (params) => {
      const versionId = param(params, 'versionId');
      const href = toolsPaths.bundleVersion(param(params, 'bundleId'), versionId);
      return [...BUNDLES_CRUMBS, bundleCrumb(params), { text: versionId, href }];
    },
    breadcrumbGroup: BundleBreadcrumbs,
  },
  {
    path: toolsPaths.gatewayPattern,
    component: GatewayDetailsPage,
    pageTitle: (params) => param(params, 'gatewayId'),
    breadcrumbs: (params) => [GATEWAYS_CRUMB, gatewayCrumb(params)],
    breadcrumbGroup: GatewayBreadcrumbs,
  },
  {
    path: toolsPaths.editGatewayPattern,
    component: EditGatewayPage,
    pageTitle: () => 'Edit gateway',
    breadcrumbs: (params) => [
      GATEWAYS_CRUMB,
      gatewayCrumb(params),
      { text: 'Edit', href: toolsPaths.editGateway(param(params, 'gatewayId')) },
    ],
    breadcrumbGroup: GatewayBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: toolsPaths.addTargetPattern,
    component: AddTargetPage,
    pageTitle: () => 'Add target',
    breadcrumbs: (params) => [
      GATEWAYS_CRUMB,
      gatewayCrumb(params),
      { text: 'Add target', href: toolsPaths.addTarget(param(params, 'gatewayId')) },
    ],
    breadcrumbGroup: GatewayBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: toolsPaths.targetPattern,
    component: TargetDetailsPage,
    pageTitle: (params) => param(params, 'targetId'),
    breadcrumbs: (params) => [
      GATEWAYS_CRUMB,
      gatewayCrumb(params),
      {
        text: param(params, 'targetId'),
        href: toolsPaths.target(param(params, 'gatewayId'), param(params, 'targetId')),
      },
    ],
    breadcrumbGroup: TargetBreadcrumbs,
  },
  {
    path: toolsPaths.editTargetPattern,
    component: EditTargetPage,
    pageTitle: () => 'Edit target',
    breadcrumbs: (params) => {
      const gatewayId = param(params, 'gatewayId');
      const targetId = param(params, 'targetId');
      return [
        GATEWAYS_CRUMB,
        gatewayCrumb(params),
        { text: targetId, href: toolsPaths.target(gatewayId, targetId) },
        { text: 'Edit', href: toolsPaths.editTarget(gatewayId, targetId) },
      ];
    },
    breadcrumbGroup: TargetBreadcrumbs,
    closesNavigation: true,
  },
];
