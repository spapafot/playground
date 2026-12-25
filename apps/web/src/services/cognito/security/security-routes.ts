import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { AppClientBreadcrumbs } from '../applications/app-clients/AppClientBreadcrumbs';
import { applicationsPaths } from '../applications/applications-paths';
import { poolSectionRoute, poolSubRoute, routePoolId } from '../cognito-route-helpers';
import { securityPaths } from './security-paths';

const AwsWafPage = lazy(async () => ({ default: (await import('./waf/AwsWafPage')).AwsWafPage }));
const EditWebAclPage = lazy(async () => ({
  default: (await import('./waf/EditWebAclPage')).EditWebAclPage,
}));
const ThreatProtectionPage = lazy(async () => ({
  default: (await import('./threat-protection/ThreatProtectionPage')).ThreatProtectionPage,
}));
const EditEnforcementPage = lazy(async () => ({
  default: (await import('./threat-protection/EditEnforcementPage')).EditEnforcementPage,
}));
const EditRiskResponsesPage = lazy(async () => ({
  default: (await import('./threat-protection/EditRiskResponsesPage')).EditRiskResponsesPage,
}));
const EditClientThreatProtectionPage = lazy(async () => ({
  default: (await import('./threat-protection/EditClientThreatProtectionPage'))
    .EditClientThreatProtectionPage,
}));
const LogStreamingPage = lazy(async () => ({
  default: (await import('./log-streaming/LogStreamingPage')).LogStreamingPage,
}));
const EditLogStreamingPage = lazy(async () => ({
  default: (await import('./log-streaming/EditLogStreamingPage')).EditLogStreamingPage,
}));

const SECTION_TEXT = {
  awsWaf: 'AWS WAF',
  threatProtection: 'Threat protection',
  logStreaming: 'Log streaming',
} as const;

function editRoute(options: {
  section: keyof typeof SECTION_TEXT;
  path: string;
  title: string;
  href: (poolId: string) => string;
  component: ServiceRoute['component'];
}): ServiceRoute {
  return poolSubRoute({
    path: options.path,
    section: options.section,
    sectionText: SECTION_TEXT[options.section],
    component: options.component,
    pageTitle: () => options.title,
    crumbs: (params) => [{ text: options.title, href: options.href(routePoolId(params)) }],
    closesNavigation: true,
  });
}

function clientIdOf(params: RouteParams): string {
  return params.clientId ?? '';
}

/** AWS WAF, threat protection (of a user pool and of an app client) and log streaming. */
export const securityRoutes: ServiceRoute[] = [
  poolSectionRoute('awsWaf', SECTION_TEXT.awsWaf, AwsWafPage),
  editRoute({
    section: 'awsWaf',
    path: securityPaths.editWebAclPattern,
    title: 'Edit AWS WAF',
    href: securityPaths.editWebAcl,
    component: EditWebAclPage,
  }),
  poolSectionRoute('threatProtection', SECTION_TEXT.threatProtection, ThreatProtectionPage),
  editRoute({
    section: 'threatProtection',
    path: securityPaths.editEnforcementPattern,
    title: 'Edit enforcement mode',
    href: securityPaths.editEnforcement,
    component: EditEnforcementPage,
  }),
  editRoute({
    section: 'threatProtection',
    path: securityPaths.editResponsesPattern,
    title: 'Edit risk responses',
    href: securityPaths.editResponses,
    component: EditRiskResponsesPage,
  }),
  poolSubRoute({
    path: securityPaths.editClientPattern,
    section: 'appClients',
    sectionText: 'App clients',
    component: EditClientThreatProtectionPage,
    pageTitle: () => 'Edit threat protection',
    crumbs: (params) => [
      {
        text: clientIdOf(params),
        href: applicationsPaths.appClient(routePoolId(params), clientIdOf(params)),
      },
      {
        text: 'Edit threat protection',
        href: securityPaths.editClient(routePoolId(params), clientIdOf(params)),
      },
    ],
    closesNavigation: true,
    breadcrumbGroup: AppClientBreadcrumbs,
  }),
  poolSectionRoute('logStreaming', SECTION_TEXT.logStreaming, LogStreamingPage),
  editRoute({
    section: 'logStreaming',
    path: securityPaths.editLogStreamingPattern,
    title: 'Edit user activity log export',
    href: securityPaths.editLogStreaming,
    component: EditLogStreamingPage,
  }),
];
