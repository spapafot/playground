import type { Breadcrumb, RouteChromeProps } from '../../types';
import { withCrumbNames } from '../components/crumb-names';
import { evaluationPaths } from './evaluations-paths';
import { useEvaluationConfiguration, useEvaluator } from './evaluations-queries';

export function EvaluatorBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const id = params.evaluatorId ?? '';
  const { data } = useEvaluator(id);
  return render(withCrumbNames(defaultItems, { [evaluationPaths.evaluator(id)]: data?.name }));
}

export function EvaluationConfigurationBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const id = params.configurationId ?? '';
  const { data } = useEvaluationConfiguration(id);
  return render(withCrumbNames(defaultItems, { [evaluationPaths.configuration(id)]: data?.name }));
}
