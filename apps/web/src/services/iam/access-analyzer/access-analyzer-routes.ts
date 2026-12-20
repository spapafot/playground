import { createElement, lazy } from 'react';
import { Navigate } from 'react-router-dom';

import type { Breadcrumb, ServiceRoute } from '../../types';
import { iamPaths } from '../iam-paths';

const ResourceAnalysisPage = lazy(async () => ({
  default: (await import('./ResourceAnalysisPage')).ResourceAnalysisPage,
}));
const FindingDetailPage = lazy(async () => ({
  default: (await import('./FindingDetailPage')).FindingDetailPage,
}));
const AnalyzerSettingsPage = lazy(async () => ({
  default: (await import('./AnalyzerSettingsPage')).AnalyzerSettingsPage,
}));
const CreateAnalyzerPage = lazy(async () => ({
  default: (await import('./CreateAnalyzerPage')).CreateAnalyzerPage,
}));
const AnalyzerDetailPage = lazy(async () => ({
  default: (await import('./AnalyzerDetailPage')).AnalyzerDetailPage,
}));
const CreateArchiveRulePage = lazy(async () => ({
  default: (await import('./ArchiveRuleFormPage')).CreateArchiveRulePage,
}));
const EditArchiveRulePage = lazy(async () => ({
  default: (await import('./ArchiveRuleFormPage')).EditArchiveRulePage,
}));

export const RESOURCE_ANALYSIS_TITLE = 'Resource analysis';
export const ANALYZER_SETTINGS_TITLE = 'Analyzer settings';
const RESOURCE_ANALYSIS_BREADCRUMB: Breadcrumb = {
  text: RESOURCE_ANALYSIS_TITLE,
  href: iamPaths.resourceAnalysis,
};
const ANALYZER_SETTINGS_BREADCRUMB: Breadcrumb = {
  text: ANALYZER_SETTINGS_TITLE,
  href: iamPaths.analyzers,
};

function analyzerCrumbs(name: string): Breadcrumb[] {
  return [ANALYZER_SETTINGS_BREADCRUMB, { text: name, href: iamPaths.analyzer(name) }];
}

/**
 * The "Access Analyzer" group of the side nav needs a link of its own: Cloudscape warns when it
 * repeats a child's. Playground has no Access Analyzer overview, so it opens Resource analysis.
 */
function AccessAnalyzerHome() {
  return createElement(Navigate, { to: iamPaths.resourceAnalysis, replace: true });
}

export const ACCESS_ANALYZER_ROUTES: ServiceRoute[] = [
  {
    path: iamPaths.accessAnalyzer,
    component: AccessAnalyzerHome,
    pageTitle: () => RESOURCE_ANALYSIS_TITLE,
    breadcrumbs: () => [RESOURCE_ANALYSIS_BREADCRUMB],
  },
  {
    path: iamPaths.resourceAnalysis,
    component: ResourceAnalysisPage,
    pageTitle: () => RESOURCE_ANALYSIS_TITLE,
    breadcrumbs: () => [RESOURCE_ANALYSIS_BREADCRUMB],
  },
  {
    path: iamPaths.findingPattern,
    component: FindingDetailPage,
    pageTitle: (params) => params.id ?? '',
    breadcrumbs: (params) => [
      { ...RESOURCE_ANALYSIS_BREADCRUMB, href: iamPaths.analyzerFindings(params.analyzer ?? '') },
      {
        text: params.id ?? '',
        href: iamPaths.finding(params.analyzer ?? '', params.id ?? ''),
      },
    ],
  },
  {
    path: iamPaths.analyzers,
    component: AnalyzerSettingsPage,
    pageTitle: () => ANALYZER_SETTINGS_TITLE,
    breadcrumbs: () => [ANALYZER_SETTINGS_BREADCRUMB],
  },
  {
    path: iamPaths.createAnalyzer,
    component: CreateAnalyzerPage,
    pageTitle: () => 'Create analyzer',
    breadcrumbs: () => [
      ANALYZER_SETTINGS_BREADCRUMB,
      { text: 'Create analyzer', href: iamPaths.createAnalyzer },
    ],
    closesNavigation: true,
  },
  {
    path: iamPaths.createArchiveRulePattern,
    component: CreateArchiveRulePage,
    pageTitle: () => 'Create archive rule',
    breadcrumbs: (params) => [
      ...analyzerCrumbs(params.name ?? ''),
      { text: 'Create archive rule', href: iamPaths.createArchiveRule(params.name ?? '') },
    ],
    closesNavigation: true,
  },
  {
    path: iamPaths.editArchiveRulePattern,
    component: EditArchiveRulePage,
    pageTitle: (params) => `Edit ${params.rule ?? ''}`,
    breadcrumbs: (params) => [
      ...analyzerCrumbs(params.name ?? ''),
      {
        text: `Edit ${params.rule ?? ''}`,
        href: iamPaths.editArchiveRule(params.name ?? '', params.rule ?? ''),
      },
    ],
    closesNavigation: true,
  },
  {
    path: iamPaths.analyzerPattern,
    component: AnalyzerDetailPage,
    pageTitle: (params) => params.name ?? '',
    breadcrumbs: (params) => analyzerCrumbs(params.name ?? ''),
  },
];
