import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { agentCorePaths } from '../agentcore-paths';
import { evaluationPaths } from './evaluations-paths';

const CreateEvaluatorPage = lazy(async () => ({
  default: (await import('./CreateEvaluatorPage')).CreateEvaluatorPage,
}));
const EvaluatorDetailsPage = lazy(async () => ({
  default: (await import('./EvaluatorDetailsPage')).EvaluatorDetailsPage,
}));
const EditEvaluatorPage = lazy(async () => ({
  default: (await import('./EditEvaluatorPage')).EditEvaluatorPage,
}));

const EVALUATIONS_CRUMB: Breadcrumb = { text: 'Evaluations', href: agentCorePaths.evaluations };
const EVALUATORS_CRUMB: Breadcrumb = {
  text: 'Custom evaluators',
  href: evaluationPaths.tab('evaluators'),
};
const CREATE_EVALUATOR_TITLE = 'Create custom evaluator';

function evaluatorId(params: RouteParams): string {
  return params.evaluatorId ?? '';
}

function evaluatorCrumbs(params: RouteParams): Breadcrumb[] {
  const id = evaluatorId(params);
  return [EVALUATIONS_CRUMB, EVALUATORS_CRUMB, { text: id, href: evaluationPaths.evaluator(id) }];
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
    closesNavigation: true,
  },
  {
    path: evaluationPaths.evaluatorPattern,
    component: EvaluatorDetailsPage,
    pageTitle: evaluatorId,
    breadcrumbs: evaluatorCrumbs,
  },
];
