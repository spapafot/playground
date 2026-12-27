import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { evaluationPaths } from './evaluations-paths';
import { EvaluationConfigurationBreadcrumbs, EvaluatorBreadcrumbs } from './EvaluationsBreadcrumbs';

const CreateEvaluatorPage = lazy(async () => ({
  default: (await import('./CreateEvaluatorPage')).CreateEvaluatorPage,
}));
const EvaluatorDetailsPage = lazy(async () => ({
  default: (await import('./EvaluatorDetailsPage')).EvaluatorDetailsPage,
}));
const EditEvaluatorPage = lazy(async () => ({
  default: (await import('./EditEvaluatorPage')).EditEvaluatorPage,
}));
const CreateConfigurationPage = lazy(async () => ({
  default: (await import('./CreateConfigurationPage')).CreateConfigurationPage,
}));
const ConfigurationDetailsPage = lazy(async () => ({
  default: (await import('./ConfigurationDetailsPage')).ConfigurationDetailsPage,
}));
const EditConfigurationPage = lazy(async () => ({
  default: (await import('./EditConfigurationPage')).EditConfigurationPage,
}));

const EVALUATIONS_CRUMB: Breadcrumb = { text: 'Evaluations', href: agentCorePaths.evaluations };
const EVALUATORS_CRUMB: Breadcrumb = {
  text: 'Custom evaluators',
  href: evaluationPaths.tab('evaluators'),
};
const CONFIGURATIONS_CRUMB: Breadcrumb = {
  text: 'Evaluation configurations',
  href: evaluationPaths.tab('evaluation-configurations'),
};
const CREATE_EVALUATOR_TITLE = 'Create custom evaluator';
const CREATE_CONFIGURATION_TITLE = 'Create evaluation configuration';

function evaluatorId(params: RouteParams): string {
  return params.evaluatorId ?? '';
}

function evaluatorCrumbs(params: RouteParams): Breadcrumb[] {
  const id = evaluatorId(params);
  return [EVALUATIONS_CRUMB, EVALUATORS_CRUMB, { text: id, href: evaluationPaths.evaluator(id) }];
}

function configurationId(params: RouteParams): string {
  return params.configurationId ?? '';
}

function configurationCrumbs(params: RouteParams): Breadcrumb[] {
  const id = configurationId(params);
  return [
    EVALUATIONS_CRUMB,
    CONFIGURATIONS_CRUMB,
    { text: id, href: evaluationPaths.configuration(id) },
  ];
}

/** Static segments ("create") come before the parameter routes. */
export const evaluationsRoutes: ServiceRoute[] = [
  {
    path: evaluationPaths.createEvaluator,
    component: CreateEvaluatorPage,
    pageTitle: () => CREATE_EVALUATOR_TITLE,
    breadcrumbs: () => [
      EVALUATIONS_CRUMB,
      EVALUATORS_CRUMB,
      { text: CREATE_EVALUATOR_TITLE, href: evaluationPaths.createEvaluator },
    ],
    closesNavigation: true,
  },
  {
    path: evaluationPaths.editEvaluatorPattern,
    component: EditEvaluatorPage,
    pageTitle: (params) => `Edit ${evaluatorId(params)}`,
    breadcrumbs: (params) => [
      ...evaluatorCrumbs(params),
      { text: 'Edit', href: evaluationPaths.editEvaluator(evaluatorId(params)) },
    ],
    breadcrumbGroup: EvaluatorBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: evaluationPaths.evaluatorPattern,
    component: EvaluatorDetailsPage,
    pageTitle: evaluatorId,
    breadcrumbs: evaluatorCrumbs,
    breadcrumbGroup: EvaluatorBreadcrumbs,
  },
  {
    path: evaluationPaths.createConfiguration,
    component: CreateConfigurationPage,
    pageTitle: () => CREATE_CONFIGURATION_TITLE,
    breadcrumbs: () => [
      EVALUATIONS_CRUMB,
      CONFIGURATIONS_CRUMB,
      { text: CREATE_CONFIGURATION_TITLE, href: evaluationPaths.createConfiguration },
    ],
    closesNavigation: true,
  },
  {
    path: evaluationPaths.editConfigurationPattern,
    component: EditConfigurationPage,
    pageTitle: (params) => `Edit ${configurationId(params)}`,
    breadcrumbs: (params) => [
      ...configurationCrumbs(params),
      { text: 'Edit', href: evaluationPaths.editConfiguration(configurationId(params)) },
    ],
    breadcrumbGroup: EvaluationConfigurationBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: evaluationPaths.configurationPattern,
    component: ConfigurationDetailsPage,
    pageTitle: configurationId,
    breadcrumbs: configurationCrumbs,
    breadcrumbGroup: EvaluationConfigurationBreadcrumbs,
  },
];
