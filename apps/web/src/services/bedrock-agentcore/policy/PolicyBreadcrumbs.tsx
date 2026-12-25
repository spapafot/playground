import type { Breadcrumb, RouteChromeProps } from '../../types';
import { withCrumbNames } from '../components/crumb-names';
import { policyPaths } from './policy-paths';
import { usePolicy, usePolicyEngine } from './policy-queries';

/** Policy > <policy engine> (> an action). */
export function PolicyEngineBreadcrumbs({
  params,
  defaultItems,
  render,
}: RouteChromeProps<Breadcrumb>) {
  const id = params.policyEngineId ?? '';
  const { data } = usePolicyEngine(id);
  return render(withCrumbNames(defaultItems, { [policyPaths.engine(id)]: data?.name }));
}

/** Policy > <policy engine> > <policy> (> Edit). */
export function PolicyBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const engineId = params.policyEngineId ?? '';
  const policyId = params.policyId ?? '';
  const { data: engine } = usePolicyEngine(engineId);
  const { data: policy } = usePolicy(engineId, policyId);
  return render(
    withCrumbNames(defaultItems, {
      [policyPaths.engine(engineId)]: engine?.name,
      [policyPaths.policy(engineId, policyId)]: policy?.name,
    }),
  );
}
