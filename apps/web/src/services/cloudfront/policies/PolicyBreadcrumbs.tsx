import { useQuery } from '@tanstack/react-query';

import type { ApiError } from '../../../api/client';
import type { Breadcrumb, RouteChromeProps } from '../../types';
import { cloudFrontPaths } from '../cloudfront-paths';
import { cloudFrontKeys } from '../cloudfront-queries';
import type { PolicyBase, PolicyDetail } from '../cloudfront-types';
import { isPolicyKind, policyLabel } from './policy-kinds';

/** With the name of the policy in place of its ID. */
export function PolicyBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { policyKind, policyId = '' } = params;
  const kind = isPolicyKind(policyKind) ? policyKind : 'cache';
  const { data } = useQuery<PolicyDetail<PolicyBase>, ApiError>({
    queryKey: cloudFrontKeys.policy(kind, policyId),
    // Breadcrumbs belong to the main chunk, the calls of the policy pages don't
    queryFn: async () => (await import('./policy-queries')).readPolicy(kind, policyId),
    enabled: isPolicyKind(policyKind),
  });
  const href = cloudFrontPaths.policy(kind, policyId);
  return render(
    defaultItems.map((item) =>
      item.href === href && data
        ? { ...item, text: policyLabel(data.settings.name, data.isManaged) }
        : item,
    ),
  );
}
