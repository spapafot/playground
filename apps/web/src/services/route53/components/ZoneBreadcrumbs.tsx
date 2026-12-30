import type { Breadcrumb, RouteChromeProps } from '../../types';
import { route53Paths } from '../route53-paths';
import { useHostedZone } from '../route53-queries';

/** The breadcrumbs of the pages inside a zone, with its name in place of its ID. */
export function ZoneBreadcrumbs({ params, defaultItems, render }: RouteChromeProps<Breadcrumb>) {
  const { zoneId = '' } = params;
  const { data: zone } = useHostedZone(zoneId);
  const zonePath = route53Paths.hostedZone(zoneId);
  return render(
    defaultItems.map((item) =>
      item.href === zonePath && zone ? { ...item, text: zone.name } : item,
    ),
  );
}
