import type { Breadcrumb, RouteChromeProps } from '../../../types';
import {
  useBatchInferenceJob,
  useInferenceProfile,
  usePromptRouter,
  useProvisionedThroughput,
} from '../inference-queries';

/** The last crumb names the resource once it has loaded; the id shows until then. */
function withLastCrumbText(items: readonly Breadcrumb[], text: string | undefined): Breadcrumb[] {
  if (!text) return [...items];
  return items.map((item, index) => (index === items.length - 1 ? { ...item, text } : item));
}

export function ProfileBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useInferenceProfile(params.profileId ?? '');
  return render(withLastCrumbText(defaultItems, data?.name));
}

export function RouterBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = usePromptRouter(params.routerArn ?? '');
  return render(withLastCrumbText(defaultItems, data?.name));
}

export function JobBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { data } = useBatchInferenceJob(params.jobId ?? '');
  return render(withLastCrumbText(defaultItems, data?.name));
}

export function ThroughputBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const { data } = useProvisionedThroughput(params.throughputArn ?? '');
  return render(withLastCrumbText(defaultItems, data?.name));
}
