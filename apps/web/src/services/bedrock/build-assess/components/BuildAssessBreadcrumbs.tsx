import type { Breadcrumb, RouteChromeProps } from '../../../types';
import { buildAssessPaths } from '../build-assess-paths';
import { useBlueprint, useEvaluationJob, useProject } from '../build-assess-queries';
import { useLibrary } from '../data-automation/libraries/library-queries';

/** The resource's crumb names it once it has loaded; its id shows until then. */
function withResourceName(
  items: readonly Breadcrumb[],
  resourceHref: string,
  name: string | undefined,
): Breadcrumb[] {
  if (!name) return [...items];
  return items.map((item) => (item.href === resourceHref ? { ...item, text: name } : item));
}

export function ProjectBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const arn = params.projectArn ?? '';
  const { data } = useProject(arn);
  return render(withResourceName(defaultItems, buildAssessPaths.project(arn), data?.name));
}

export function BlueprintBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const arn = params.blueprintArn ?? '';
  const { data } = useBlueprint(arn);
  return render(withResourceName(defaultItems, buildAssessPaths.blueprint(arn), data?.name));
}

export function LibraryBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const arn = params.libraryArn ?? '';
  const { data } = useLibrary(arn);
  return render(withResourceName(defaultItems, buildAssessPaths.library(arn), data?.name));
}

export function EvaluationBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const arn = params.jobArn ?? '';
  const { data } = useEvaluationJob(arn);
  return render(withResourceName(defaultItems, buildAssessPaths.evaluation(arn), data?.name));
}
